// The API client: openapi-fetch typed from the pinned contract (openapi/openapi.yaml →
// src/api/schema.d.ts). Two clients share one fetch:
// - `api` for public calls (catalog, store, cart quote, guest orders);
// - `authApi` for the customer's own calls: Bearer token, refreshed 60 s before expiry; a 401
//   refreshes once and retries once, then the session is cleared (log in again, M4).
// Failures become ApiError / NetworkError through `call()`; the body is never logged.
import createClient from 'openapi-fetch';

import { ApiError, parseRetryAfter } from '@/api/errors';
import { apiBaseUrl, appHeaders, NetworkError, pathOf, timedFetch } from '@/api/http';
import type { paths } from '@/api/schema';
import { clearSession, getAccessToken, refreshSession } from '@/auth/session';
import { env } from '@/config/env';
import { addApiBreadcrumb } from '@/observability/sentry';

function withHeaders(request: Request, token: string | null): Request {
  const headers = new Headers(request.headers);
  for (const [name, value] of Object.entries(appHeaders())) headers.set(name, value);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return new Request(request, { headers });
}

async function codeOf(response: Response): Promise<string | undefined> {
  try {
    const body: unknown = await response.clone().json();
    const code = body && typeof body === 'object' ? (body as { code?: unknown }).code : undefined;
    return typeof code === 'string' ? code : undefined;
  } catch {
    return undefined;
  }
}

async function send(request: Request, auth: boolean): Promise<Response> {
  apiBaseUrl(); // throws ConfigError when the build has no API address
  const path = pathOf(request.url);
  const token = auth ? await getAccessToken() : null;
  const spare = token ? request.clone() : null; // the body can be sent only once

  let response: Response;
  try {
    response = await timedFetch(withHeaders(request, token));
    if (response.status === 401 && token && spare) {
      const fresh = await refreshSession(token);
      if (fresh === null) {
        await clearSession(); // no refresh token, or the refresh was refused
      } else if (fresh !== token) {
        response = await timedFetch(withHeaders(spare, fresh));
        if (response.status === 401) await clearSession();
      }
      // The same token back: the refresh couldn't reach the server; keep the session, this request fails.
    }
  } catch (error) {
    if (error instanceof NetworkError) addApiBreadcrumb({ path, failure: error.kind });
    throw error;
  }
  if (response.status >= 500 || response.status === 429) addApiBreadcrumb({ status: response.status, path, code: await codeOf(response) });
  return response;
}

const baseUrl = env.apiBaseUrl ?? 'http://api-address-not-set.invalid';

/** Public calls. */
export const api = createClient<paths>({ baseUrl, fetch: (request) => send(request, false) });

/** The logged-in customer's calls. */
export const authApi = createClient<paths>({ baseUrl, fetch: (request) => send(request, true) });

/** The data of a 2xx answer; otherwise an ApiError (status, path, code, Retry-After). */
export async function call<T>(pending: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  const { data, error, response } = await pending;
  if (response.ok) return data as T;
  throw new ApiError({
    status: response.status,
    path: pathOf(response.url),
    body: error ?? null,
    retryAfter: parseRetryAfter(response.headers.get('Retry-After')),
  });
}
