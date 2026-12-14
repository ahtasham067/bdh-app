// The customer's session (DATA_AND_SECURITY "Mobile authentication"), the website's
// lib/client/auth-session.ts on expo-secure-store instead of localStorage:
// - `token`, `refreshToken` and `expiresAt` only in secure-store (Keychain AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
//   Android Keystore), never in MMKV, logs or crash reports;
// - refreshed 60 s before it expires, one refresh at a time (refresh tokens rotate);
// - a refresh the server refuses (401) logs the customer out on this phone.
// Guest order tokens live here too, keyed by order id, with the list of the guest orders placed on this
// phone (newest first, at most 20), which push registration sends (src/push/register.ts).
import * as SecureStore from 'expo-secure-store';

import { apiBaseUrl, appHeaders, timedFetch } from '@/api/http';

export interface SessionTokens {
  token: string;
  refreshToken?: string;
  /** Epoch seconds, on this phone's clock, when `token` expires. */
  expiresAt?: number;
}

export type SessionStatus = 'loading' | 'signedOut' | 'signedIn';

const KEYS = { token: 'auth.token', refreshToken: 'auth.refreshToken', expiresAt: 'auth.expiresAt' } as const;
/** How the app keeps anything in secure-store (the tokens; a guest's remembered details): this phone only, no backups. */
export const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const OPTIONS = SECURE_STORE_OPTIONS;
const REFRESH_MARGIN_SECONDS = 60;

let current: SessionTokens | null | undefined; // undefined: not read from secure-store yet
let loading: Promise<SessionTokens | null> | null = null;
let refreshing: Promise<string | null> | null = null;
const listeners = new Set<() => void>();

function announce(): void {
  for (const listener of listeners) listener();
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function sessionStatus(): SessionStatus {
  if (current === undefined) return 'loading';
  return current ? 'signedIn' : 'signedOut';
}

/** Reads the saved session once (app start). */
export function loadSession(): Promise<SessionTokens | null> {
  if (current !== undefined) return Promise.resolve(current);
  loading ??= (async () => {
    try {
      const [token, refreshToken, expiresAt] = await Promise.all([
        SecureStore.getItemAsync(KEYS.token, OPTIONS),
        SecureStore.getItemAsync(KEYS.refreshToken, OPTIONS),
        SecureStore.getItemAsync(KEYS.expiresAt, OPTIONS),
      ]);
      const expires = expiresAt ? Number(expiresAt) : undefined;
      current = token ? { token, refreshToken: refreshToken ?? undefined, expiresAt: Number.isFinite(expires) ? expires : undefined } : null;
    } catch {
      current = null; // unreadable (e.g. restored to another phone): logged out
    }
    loading = null;
    announce();
    return current;
  })();
  return loading;
}

/** The token's lifetime from its own claims, so a phone clock that is off does not matter. */
export function tokenLifetime(token: string | undefined): number | undefined {
  try {
    const part = (token ?? '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '=')));
    return typeof payload.exp === 'number' && typeof payload.iat === 'number' ? payload.exp - payload.iat : undefined;
  } catch {
    return undefined;
  }
}

/** Stores a login or refresh answer. */
export async function saveSession({ token, refreshToken, expiresAt }: SessionTokens): Promise<void> {
  const lifetime = refreshToken ? tokenLifetime(token) : undefined;
  const expires = lifetime !== undefined ? Math.floor(Date.now() / 1000) + lifetime : expiresAt;
  current = { token, refreshToken, expiresAt: expires };
  await SecureStore.setItemAsync(KEYS.token, token, OPTIONS);
  await (refreshToken ? SecureStore.setItemAsync(KEYS.refreshToken, refreshToken, OPTIONS) : SecureStore.deleteItemAsync(KEYS.refreshToken, OPTIONS));
  await (expires !== undefined ? SecureStore.setItemAsync(KEYS.expiresAt, String(expires), OPTIONS) : SecureStore.deleteItemAsync(KEYS.expiresAt, OPTIONS));
  announce();
}

/** Forgets the session on this phone (secure-store only; logout's server call is M4). */
export async function clearSession(): Promise<void> {
  current = null;
  await Promise.all(Object.values(KEYS).map((key) => SecureStore.deleteItemAsync(key, OPTIONS)));
  announce();
}

/** The access token, refreshed first when it is about to expire; null when logged out. */
export async function getAccessToken(): Promise<string | null> {
  const session = await loadSession();
  if (!session) return null;
  if (!session.refreshToken || typeof session.expiresAt !== 'number') return session.token;
  if (session.expiresAt - Date.now() / 1000 > REFRESH_MARGIN_SECONDS) return session.token;
  return refreshSession(session.token);
}

/**
 * Exchanges the refresh token for a new session, one refresh at a time. `staleToken` is the token a
 * request was refused with: when another request has already replaced it, that new token is used.
 * Returns the new token; null when logged out; the old token when offline (the request then fails itself).
 */
export async function refreshSession(staleToken?: string): Promise<string | null> {
  const session = await loadSession();
  if (!session) return null;
  if (staleToken && session.token !== staleToken) return session.token;
  refreshing ??= runRefresh(session).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function runRefresh(session: SessionTokens): Promise<string | null> {
  if (!session.refreshToken) return null;
  let response: Response;
  try {
    response = await timedFetch(
      new Request(`${apiBaseUrl()}/api/auth/refresh`, {
        method: 'POST',
        headers: { ...appHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      }),
    );
  } catch {
    return session.token; // offline: keep the session
  }
  if (response.ok) {
    const data = (await response.json()) as { token: string; refreshToken: string; expiresAt?: number | null };
    if (current?.token !== session.token) return current?.token ?? null; // logged out or replaced meanwhile
    await saveSession({ token: data.token, refreshToken: data.refreshToken, expiresAt: data.expiresAt ?? undefined });
    return data.token;
  }
  // The session was ended (logged out elsewhere, password changed): log out here as well.
  if (response.status === 401) {
    await clearSession();
    return null;
  }
  return session.token;
}

// --- Guest order tokens: proof of a guest's order, sent only in request bodies -------------------

function guestKey(orderId: string | number): string {
  const id = String(orderId);
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw new Error('Unexpected order id');
  return `guest.${id}`;
}

/** The most guest orders one push registration may link (the server's MAX_GUEST_ORDERS). */
export const MAX_GUEST_ORDERS = 20;
const GUEST_INDEX = 'guest.index';
const ORDER_ID = /^[1-9]\d{0,17}$/;

async function guestIndex(): Promise<string[]> {
  try {
    const list: unknown = JSON.parse((await SecureStore.getItemAsync(GUEST_INDEX, OPTIONS)) ?? '[]');
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string' && ORDER_ID.test(id)) : [];
  } catch {
    return [];
  }
}

async function writeGuestIndex(ids: string[]): Promise<void> {
  await SecureStore.setItemAsync(GUEST_INDEX, JSON.stringify(ids.slice(0, MAX_GUEST_ORDERS)), OPTIONS);
}

/**
 * Keeps a guest order's token. `push: false` (a token from a link, not from this phone's checkout) keeps it
 * out of the orders this phone's pushes follow (`listGuestOrders`).
 */
export function saveGuestToken(orderId: string | number, token: string, { push = true }: { push?: boolean } = {}): Promise<void> {
  const key = guestKey(orderId);
  return (async () => {
    await SecureStore.setItemAsync(key, token, OPTIONS);
    const id = String(orderId);
    if (push && ORDER_ID.test(id)) await writeGuestIndex([id, ...(await guestIndex()).filter((entry) => entry !== id)]);
  })();
}

/** Whether a guest order was placed on this phone (its token came from this phone's checkout, not a link). */
export async function guestOrderPlacedHere(orderId: string | number): Promise<boolean> {
  return (await guestIndex()).includes(String(orderId));
}

export function getGuestToken(orderId: string | number): Promise<string | null> {
  return SecureStore.getItemAsync(guestKey(orderId), OPTIONS);
}

export function deleteGuestToken(orderId: string | number): Promise<void> {
  const key = guestKey(orderId);
  return (async () => {
    await SecureStore.deleteItemAsync(key, OPTIONS);
    const id = String(orderId);
    const index = await guestIndex();
    if (index.includes(id)) await writeGuestIndex(index.filter((entry) => entry !== id));
  })();
}

/** The guest orders placed on this phone with their tokens, newest first (at most 20). */
export async function listGuestOrders(): Promise<{ orderId: string; guestToken: string }[]> {
  const orders: { orderId: string; guestToken: string }[] = [];
  for (const orderId of await guestIndex()) {
    const guestToken = await getGuestToken(orderId);
    if (guestToken && guestToken.length <= 100) orders.push({ orderId, guestToken });
  }
  return orders;
}

/** Tests only: forget the in-memory copy so the next call reads secure-store again. */
export function __resetSessionForTests(): void {
  current = undefined;
  loading = null;
  refreshing = null;
  listeners.clear();
}
