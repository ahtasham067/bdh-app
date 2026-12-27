// The query cache (NON_FUNCTIONAL "Offline and cache"): TanStack Query, persisted to MMKV.
// - GETs retry twice with backoff, only for a lost connection, a time-out or a 5xx; never a 4xx
//   (429 included: the customer sees the message, the app doesn't loop). Mutations never retry.
// - A load that still fails, or succeeds, tells src/offline/reachability.ts whether the shop answers
//   (the "We can't reach the shop right now" notice).
// - Only the families in src/offline/cachePolicy.ts are saved, each for its own time (counted again
//   when the cache is read back) and within its cap; never secrets, quotes, ordering status or places.
// - The saved cache stays under 5 MB (lists give way first, then products), is forgotten after 30
//   days unused and when CACHE_SCHEMA_VERSION changes; then the picture cache is emptied too.
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { QueryCache, QueryClient, type Query } from '@tanstack/react-query';
import type { PersistedClient, PersistQueryClientOptions } from '@tanstack/react-query-persist-client';

import { isRetryable } from '@/api/errors';
import { familyOf, FAMILIES, prune, serializeWithinCap } from '@/offline/cachePolicy';
import { clearPictureCache } from '@/offline/pictureCache';
import { noteLoadFailure, noteLoadSuccess } from '@/offline/reachability';
import { reportLoadFailure } from '@/observability/sentry';
import { createStore } from '@/storage/kv';

export const CACHE_SCHEMA_VERSION = '1';
export const CACHE_MAX_BYTES = 5 * 1024 * 1024;
export const CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const STORAGE_KEY = 'query-cache';

/** The families saved on the phone (src/offline/cachePolicy.ts). */
export const PERSISTED_KEYS: ReadonlySet<string> = new Set<string>(Object.keys(FAMILIES));

export function shouldPersist(query: Pick<Query, 'queryKey' | 'state'>): boolean {
  return query.state.status === 'success' && familyOf(query.queryKey) !== null;
}

/** 1 s, then 3 s. */
export function retryDelay(attempt: number): number {
  return Math.min(1000 * 3 ** attempt, 9000);
}

export function createQueryClient(): QueryClient {
  const client = new QueryClient({
    // Every load that fails (after its retries) goes to the Metro console and, the server's faults only, to
    // Sentry; then it and every answer from the network say whether the shop can be reached.
    queryCache: new QueryCache({
      onError: (error, query) => {
        reportLoadFailure(error, String(query.queryKey[0]));
        noteLoadFailure(error);
      },
      onSuccess: () => noteLoadSuccess(),
    }),
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => failureCount < 2 && isRetryable(error),
        retryDelay,
        refetchOnReconnect: true,
      },
      mutations: { retry: false },
    },
  });
  // Restored queries take these too, so a saved product stays 7 days even before a screen shows it.
  for (const [family, policy] of Object.entries(FAMILIES)) {
    client.setQueryDefaults([family], { staleTime: policy.staleTime, gcTime: policy.keep });
  }
  return client;
}

/** The saved cache as text: pruned by family and within the 5 MB cap. */
export function serializeCache(client: PersistedClient): string {
  return serializeWithinCap(client, CACHE_MAX_BYTES);
}

/**
 * The saved cache, read back. Too old or from another schema, it is dropped whole (persistOptions), and
 * the picture cache goes too. Otherwise each family's keep time counts again: a cache left unused for
 * days returns without the queries that have expired meanwhile.
 */
export function deserializeCache(text: string, now = Date.now()): PersistedClient {
  const client = JSON.parse(text) as PersistedClient;
  if (now - client.timestamp > CACHE_MAX_AGE_MS || client.buster !== CACHE_SCHEMA_VERSION) {
    clearPictureCache();
    return client;
  }
  return { ...client, clientState: { ...client.clientState, queries: prune(client.clientState.queries, now) } };
}

/** The persisted cache lives in its own MMKV instance (or memory while MMKV can't start, src/storage/kv.ts). */
const cacheStore = createStore('query-cache');
// When MMKV opens late, the snapshot written meanwhile is the newer one.
cacheStore.setMerge(STORAGE_KEY, (_stored, memory) => memory);

export const persister = createSyncStoragePersister({
  key: STORAGE_KEY,
  storage: {
    getItem: (key) => cacheStore.getString(key) ?? null,
    setItem: (key, value) => cacheStore.set(key, value),
    removeItem: (key) => cacheStore.remove(key),
  },
  serialize: serializeCache,
  deserialize: (text) => deserializeCache(text),
  throttleTime: 1000,
});

export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister,
  maxAge: CACHE_MAX_AGE_MS,
  buster: CACHE_SCHEMA_VERSION,
  dehydrateOptions: { shouldDehydrateQuery: shouldPersist },
};
