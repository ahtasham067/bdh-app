import * as SecureStore from 'expo-secure-store';

import {
  __resetSessionForTests,
  clearSession,
  deleteGuestToken,
  getAccessToken,
  getGuestToken,
  loadSession,
  saveGuestToken,
  saveSession,
  sessionStatus,
  tokenLifetime,
} from '../session';

const fetchMock = jest.fn<Promise<Response>, [Request]>();
global.fetch = fetchMock as unknown as typeof fetch;

const jwt = (claims: object) => `h.${btoa(JSON.stringify(claims)).replace(/=+$/, '')}.s`;
const NOW = 1_800_000_000;

beforeEach(() => {
  fetchMock.mockReset();
  __resetSessionForTests();
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  jest.spyOn(Date, 'now').mockReturnValue(NOW * 1000);
});

afterEach(() => jest.restoreAllMocks());

test('tokens live in secure-store, readable only after the first unlock on this device', async () => {
  await saveSession({ token: jwt({ iat: 1, exp: 3601 }), refreshToken: 'r1' });
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('auth.token', expect.any(String), {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
  __resetSessionForTests();
  expect(sessionStatus()).toBe('loading');
  await expect(loadSession()).resolves.toEqual({ token: jwt({ iat: 1, exp: 3601 }), refreshToken: 'r1', expiresAt: NOW + 3600 });
  expect(sessionStatus()).toBe('signedIn');
});

test('the expiry comes from the token lifetime on this phone clock, not the server clock', () => {
  expect(tokenLifetime(jwt({ iat: 100, exp: 3700 }))).toBe(3600);
  expect(tokenLifetime('not-a-jwt')).toBeUndefined();
});

test('a token far from expiry is used as it is', async () => {
  await saveSession({ token: jwt({ iat: 1, exp: 3601 }), refreshToken: 'r1' });
  await expect(getAccessToken()).resolves.toBe(jwt({ iat: 1, exp: 3601 }));
  expect(fetchMock).not.toHaveBeenCalled();
});

test('within 60 s of expiry the token is refreshed first, once for every caller', async () => {
  await saveSession({ token: 'old', refreshToken: 'r1', expiresAt: NOW + 30 });
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ token: jwt({ iat: 1, exp: 3601 }), refreshToken: 'r2' }), { status: 200 }));
  const tokens = await Promise.all([getAccessToken(), getAccessToken(), getAccessToken()]);
  expect(new Set(tokens)).toEqual(new Set([jwt({ iat: 1, exp: 3601 })]));
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(await SecureStore.getItemAsync('auth.refreshToken')).toBe('r2');
});

test('offline, the old token is kept and the request fails by itself', async () => {
  await saveSession({ token: 'old', refreshToken: 'r1', expiresAt: NOW + 30 });
  fetchMock.mockRejectedValue(new TypeError('Network request failed'));
  await expect(getAccessToken()).resolves.toBe('old');
  expect(sessionStatus()).toBe('signedIn');
});

test('a refused refresh logs out on this phone', async () => {
  await saveSession({ token: 'old', refreshToken: 'r1', expiresAt: NOW + 30 });
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }));
  await expect(getAccessToken()).resolves.toBeNull();
  expect(sessionStatus()).toBe('signedOut');
  expect(await SecureStore.getItemAsync('auth.token')).toBeNull();
});

test('clearing forgets every token', async () => {
  await saveSession({ token: 't', refreshToken: 'r', expiresAt: NOW + 3600 });
  await clearSession();
  expect(await loadSession()).toBeNull();
  for (const key of ['auth.token', 'auth.refreshToken', 'auth.expiresAt']) expect(await SecureStore.getItemAsync(key)).toBeNull();
});

test('guest order tokens are kept per order in secure-store', async () => {
  await saveGuestToken(42, 'guest-secret');
  await expect(getGuestToken('42')).resolves.toBe('guest-secret');
  await deleteGuestToken(42);
  await expect(getGuestToken(42)).resolves.toBeNull();
  expect(() => saveGuestToken('../42', 'x')).toThrow('Unexpected order id');
});
