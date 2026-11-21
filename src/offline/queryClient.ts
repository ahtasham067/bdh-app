// The query cache (NON_FUNCTIONAL "Offline and cache"): TanStack Query, persisted to MMKV.
// M1 sets up the plumbing; M2 adds each query's fresh / kept times and its key to PERSISTED_KEYS.
// - GETs retry twice with backoff, only for a lost connection, a time-out or a 5xx; never a 4xx
//   (429 included: the customer sees the message, the app doesn't loop). Mutations never retry.
// - Only allow-listed queries are saved; never secrets, quotes, ordering status or places.
// - The saved cache is capped at 5 MB (oldest dropped first), forgotten after 30 days, and dropped
//   when CACHE_SCHEMA_VERSION changes.
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { QueryClient, type Query } from '@tanstack/react-query';
import type { PersistedClient, PersistQueryClientOptions } from '@tanstack/react-query-persist-client';

import { isRetryable } from '@/api/errors';
import { createStore } from '@/storage/kv';

export const CACHE_SCHEMA_VERSION = '1';
export const CACHE_MAX_BYTES = 5 * 1024 * 1024;
export const CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const STORAGE_KEY = 'query-cache';

/** The first segment of every query key that may be saved on the phone (filled in M2). */
export const PERSISTED_KEYS: ReadonlySet<string> = new Set<string>();

export function shouldPersist(query: Pick<Query, 'queryKey' | 'state'>): boolean {
  const [first] = query.queryKey;
  return query.state.status === 'success' && typeof first === 'string' && PERSISTED_KEYS.has(first);
}

/** 1 s, then 3 s. */
export function retryDelay(attempt: number): number {
  return Math.min(1000 * 3 ** attempt, 9000);
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => failureCount < 2 && isRetryable(error),
        retryDelay,
        refetchOnReconnect: true,
      },
      mutations: { retry: false },
    },
  });
}

/** The size of a string once stored (UTF-8 bytes). */
function byteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

/** The saved cache as text, the oldest queries dropped until it fits in `maxBytes`. */
export function serializeWithinCap(client: PersistedClient, maxBytes = CACHE_MAX_BYTES): string {
  let text = JSON.stringify(client);
  if (byteLength(text) <= maxBytes) return text;
  const queries = [...client.clientState.queries].sort((a, b) => a.state.dataUpdatedAt - b.state.dataUpdatedAt);
  while (queries.length > 0) {
    queries.shift();
    text = JSON.stringify({ ...client, clientState: { ...client.clientState, queries } });
    if (byteLength(text) <= maxBytes) return text;
  }
  return JSON.stringify({ ...client, clientState: { ...client.clientState, queries: [] } });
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
  serialize: (client) => serializeWithinCap(client),
  throttleTime: 1000,
});

export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister,
  maxAge: CACHE_MAX_AGE_MS,
  buster: CACHE_SCHEMA_VERSION,
  dehydrateOptions: { shouldDehydrateQuery: shouldPersist },
};
