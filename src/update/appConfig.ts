// The update prompts (API_CONTRACT §5 and "API versioning"; designs 54 and 55): GET /api/app/config says
// which version is newest (a soft, dismissible "Update available", once per version) and the oldest one
// still allowed to order (below it, checkout is blocked; browsing and My orders still work). Asked when
// Home or Checkout opens (again after 10 minutes), never saved on the phone (not a cached family): a
// stale answer must not block checkout.
import { useQuery } from '@tanstack/react-query';
import { Platform } from 'react-native';

import { api, call } from '@/api/client';
import { APP_VERSION } from '@/api/http';
import { isOlderThan } from '@/orders/version';

export interface AppConfig {
  minimumVersion?: string | null;
  latestVersion?: string | null;
  message?: string | null;
  storeUrl?: string | null;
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

export function useUpdateState(): UpdateState {
  const { data } = useQuery({
    queryKey: ['app-config', platform, APP_VERSION],
    queryFn: ({ signal }) => fetchAppConfig({ signal }),
    staleTime: 10 * 60 * 1000,
  });
  return updateState(data);
}
