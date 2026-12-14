// The update prompts (API_CONTRACT §5 and "API versioning"; designs 54 and 55): GET /api/app/config says
// which version is newest (a soft, dismissible "Update available", once per version) and the oldest one
// still allowed to order (below it, checkout is blocked; browsing and My orders still work). Asked when
// Home, Checkout or Account opens (again after 10 minutes), never saved on the phone (not a cached
// family): a stale answer must not block checkout. Only `flags.push`'s last answer is kept
// (`usePushOffered`), for the notification settings.
import { useQuery } from '@tanstack/react-query';
import { Platform } from 'react-native';

import { api, call } from '@/api/client';
import { APP_VERSION } from '@/api/http';
import { isOlderThan } from '@/orders/version';
import { appStore } from '@/storage/kv';

export interface AppConfig {
  minimumVersion?: string | null;
  latestVersion?: string | null;
  message?: string | null;
  storeUrl?: string | null;
  /** push: the server sends order updates (ask for the permission only while it is true). */
  flags?: { push?: boolean; onlinePayments?: boolean; courierTracking?: boolean } | null;
}

const platform = Platform.OS === 'ios' ? 'ios' : 'android';

export async function fetchAppConfig({ signal }: { signal?: AbortSignal } = {}): Promise<AppConfig> {
  return (await call(api.GET('/api/app/config', { params: { query: { platform, version: APP_VERSION } }, signal }))) as AppConfig;
}

export interface UpdateState {
  /** A newer version is in the store (the soft prompt's version), else null. */
  newer: string | null;
  /** This build is below the minimum: checkout is blocked. */
  required: boolean;
  /** The forced update's own words, when the server has some. */
  message: string | null;
  storeUrl: string | null;
}

export function updateState(config: AppConfig | undefined, build = APP_VERSION): UpdateState {
  return {
    newer: config && isOlderThan(build, config.latestVersion) ? (config.latestVersion as string) : null,
    required: Boolean(config && isOlderThan(build, config.minimumVersion)),
    message: config?.message?.trim() || null,
    storeUrl: config?.storeUrl || null,
  };
}

/** The server's answer (undefined while unknown: loading, offline, or refused). */
export function useAppConfig(): AppConfig | undefined {
  return useAppConfigQuery().data;
}

function useAppConfigQuery() {
  return useQuery({
    queryKey: ['app-config', platform, APP_VERSION],
    queryFn: async ({ signal }) => {
      const config = await fetchAppConfig({ signal });
      // Every answer keeps `flags.push`, wherever it was asked (Home, Checkout, Account): see usePushOffered.
      const push = config?.flags?.push;
      if (typeof push === 'boolean') appStore.set(PUSH_OFFERED_KEY, push ? 'on' : 'off');
      return config;
    },
    staleTime: 10 * 60 * 1000,
  });
}

export const PUSH_OFFERED_KEY = 'push.offered';
// The answer in memory is newer than one read from a store that opened late.
appStore.setMerge(PUSH_OFFERED_KEY, (_stored, memory) => memory);

/**
 * Whether the server sends order updates (`flags.push`; FEATURES: off, "no permission prompt, no
 * notification settings"). Its last answer is kept on the phone (nothing secret), so Account and
 * Notifications know it offline or when the config can't be loaded. Before the first answer ever:
 * null while it is being asked, then off (offline, or refused).
 */
export function usePushOffered(): boolean | null {
  const query = useAppConfigQuery();
  const answer = query.data?.flags?.push;
  if (typeof answer === 'boolean') return answer;
  const kept = appStore.getString(PUSH_OFFERED_KEY);
  if (kept) return kept === 'on';
  return query.isFetching ? null : false;
}

export function useUpdateState(): UpdateState {
  return updateState(useAppConfig());
}
