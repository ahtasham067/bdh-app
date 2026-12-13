// The API client: openapi-fetch typed from the pinned contract (openapi/openapi.yaml →
// src/api/schema.d.ts). Two clients share one fetch:
// - `api` for public calls (catalog, store, cart quote, guest orders);
// - `authApi` for the customer's own calls: Bearer token, refreshed 60 s before expiry; a 401
//   refreshes once and retries once, then the session is cleared (log in again, M4).
// Failures become ApiError / NetworkError / UnexpectedResponseError through `call()`. In development the
// Metro console shows the API address and every failed request (method, URL, status or network failure,
// and a short excerpt of an error body, except for account and order calls); reports never carry a body.
import createClient from 'openapi-fetch';

import { ApiError, parseRetryAfter, UnexpectedResponseError } from '@/api/errors';
import { apiBaseUrl, appHeaders, NetworkError, pathOf, timedFetch } from '@/api/http';
import type { paths } from '@/api/schema';
import { clearSession, getAccessToken, refreshSession } from '@/auth/session';
import { env } from '@/config/env';
import { addApiBreadcrumb } from '@/observability/sentry';
import { withoutPushTokens } from '@/push/token';

function withHeaders(request: Request, token: string | null): Request {
  const headers = new Headers(request.headers);
  for (const [name, value] of Object.entries(appHeaders())) headers.set(name, value);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return new Request(request, { headers });
}

const devConsole = __DEV__ && process.env.NODE_ENV !== 'test';

if (devConsole) console.log(`[api] base URL: ${env.apiBaseUrl ?? '(not set: EXPO_PUBLIC_API_BASE_URL)'}`);
// A setting that was refused (an EXPO_PUBLIC_SITE_URL with a path…) would otherwise go unnoticed.
if (devConsole && env.problems.length > 0) console.warn(`[env] ${env.problems.join(' ')}`);

/** Paths whose answers may hold personal data or tokens: never excerpted, even in development. */
const PRIVATE_PATHS = /^\/api\/(auth|me|orders|addresses|account|payments|push)\b/;

/** One line in the Metro console (development only): what failed and why. */
async function devLog(request: Request, path: string, outcome: Response | NetworkError) {
  if (!devConsole) return;
  const url = withoutPushTokens(request.url); // DELETE /api/push/devices/<token>
  if (outcome instanceof NetworkError) {
    console.log(`[api] ${request.method} ${url} -> no answer (${outcome.kind}). Is the website's test stack running and reachable? (npm run lan)`);
    return;
  }
  let excerpt = '';
  if (!PRIVATE_PATHS.test(path)) {
    try {
      excerpt = (await outcome.clone().text()).slice(0, 300);
    } catch {
      excerpt = '';
    }
  }
  console.log(`[api] ${request.method} ${url} -> HTTP ${outcome.status}${excerpt ? ` ${excerpt}` : ''}`);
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

/** none: public; session: the customer's token, a 401 refreshes once and then logs out; password: the token, but a 401 is the answer (a wrong password, not a dead session). */
type Auth = 'none' | 'session' | 'password';

async function send(request: Request, auth: Auth): Promise<Response> {
  apiBaseUrl(); // throws ConfigError when the build has no API address
  const path = withoutPushTokens(pathOf(request.url)); // a push token in the path is never reported whole
  const token = auth === 'none' ? null : await getAccessToken();
  const spare = token ? request.clone() : null; // the body can be sent only once

  let response: Response;
  try {
    response = await timedFetch(withHeaders(request, token));
    if (response.status === 401 && token && spare && auth === 'session') {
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
    if (error instanceof NetworkError) {
      addApiBreadcrumb({ path, failure: error.kind });
      await devLog(request, path, error);
    }
    throw error;
  }
  if (response.status >= 500 || response.status === 429) addApiBreadcrumb({ status: response.status, path, code: await codeOf(response) });
  if (!response.ok) await devLog(request, path, response);
  return response;
}

const baseUrl = env.apiBaseUrl ?? 'http://api-address-not-set.invalid';

/** Public calls. */
export const api = createClient<paths>({ baseUrl, fetch: (request) => send(request, 'none') });

/** The logged-in customer's calls. */
export const authApi = createClient<paths>({ baseUrl, fetch: (request) => send(request, 'session') });

/**
 * The calls that check the customer's password (change password, delete account): with the token, but a
 * 401 is returned as it is, since it means the password is wrong; refreshing and logging out would end
 * the session over a typing mistake (the website sends these with a plain fetch too).
 */
export const passwordApi = createClient<paths>({ baseUrl, fetch: (request) => send(request, 'password') });

/** The data of a 2xx answer; otherwise an ApiError (status, path, code, Retry-After). */
export async function call<T>(pending: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  let result: { data?: T; error?: unknown; response: Response };
  try {
    result = await pending;
  } catch (failure) {
    // No answer (NetworkError, ConfigError) or a cancelled request passes as it is; anything else is a
    // 2xx the client couldn't read (not JSON).
    if (failure instanceof NetworkError || (failure instanceof Error && (failure.name === 'AbortError' || failure.name === 'ConfigError'))) throw failure;
    if (devConsole) console.log(`[api] unreadable answer: ${failure instanceof Error ? failure.message : String(failure)}`);
    throw new UnexpectedResponseError('(unknown)', failure instanceof Error ? failure.name : 'unreadable');
  }
  const { data, error, response } = result;
  if (response.ok) return data as T;
  throw new ApiError({
    status: response.status,
    path: withoutPushTokens(pathOf(response.url)),
    body: error ?? null,
    retryAfter: parseRetryAfter(response.headers.get('Retry-After')),
  });
}
