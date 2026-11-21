// What every request to the site carries (API_CONTRACT "Rules for every call"): `Accept:
// application/json` exactly (with `*/*` the backend's 404 and 500 come back as empty HTML), the
// app's platform and version, and a 15 s time-out (NON_FUNCTIONAL "Other calls").
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { env } from '@/config/env';

export const REQUEST_TIMEOUT_MS = 15_000;

/** The app's version (app.config.ts `version`), sent as X-App-Version. */
export const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';

export function appHeaders(): Record<string, string> {
  return {
    Accept: 'application/json',
    'X-App-Platform': Platform.OS === 'ios' ? 'ios' : 'android',
    'X-App-Version': APP_VERSION,
  };
}

/** The request couldn't reach the server: no connection, or no answer within the time-out. */
export class NetworkError extends Error {
  constructor(readonly kind: 'offline' | 'timeout') {
    super(kind === 'timeout' ? 'The request timed out' : 'The request could not be sent');
    this.name = 'NetworkError';
  }
}

/** The build has no API address (EXPO_PUBLIC_API_BASE_URL): a set-up problem, not the user's. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export function apiBaseUrl(): string {
  if (!env.apiBaseUrl) throw new ConfigError(env.problems.join(' ') || 'EXPO_PUBLIC_API_BASE_URL is not set.');
  return env.apiBaseUrl;
}

/** A URL's path without the origin, query or fragment: what may be logged. */
export function pathOf(url: string): string {
  return url.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i, '').split(/[?#]/)[0] || '/';
}

/** `fetch` with the time-out; a caller's own abort signal still cancels it. */
export async function timedFetch(request: Request, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const outer = request.signal;
  const cancel = () => controller.abort();
  if (outer?.aborted) controller.abort();
  outer?.addEventListener?.('abort', cancel);
  try {
    return await fetch(new Request(request, { signal: controller.signal }));
  } catch (error) {
    if (timedOut) throw new NetworkError('timeout');
    if (outer?.aborted) throw error; // the caller cancelled (TanStack Query): not a failure
    throw new NetworkError('offline');
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener?.('abort', cancel);
  }
}
