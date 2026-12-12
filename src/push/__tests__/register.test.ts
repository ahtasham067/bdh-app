import * as Sentry from '@sentry/react-native';
import { onlineManager } from '@tanstack/react-query';
import { waitFor } from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';

import { deleteAccount, login, logout } from '@/auth/account';
import { deleteGuestToken, listGuestOrders, saveGuestToken, saveSession, sessionStatus, __resetSessionForTests } from '@/auth/session';
import { scrubText } from '@/observability/sentry';
import { forgetPushToken, startPush, syncPush, unsubscribePush, __resetPushForTests } from '@/push/register';
import { setPushEnabled, __resetPushSettingsForTests } from '@/push/settings';
import { maskedPushToken, withoutPushTokens } from '@/push/token';
import { requestErrors, responseErrors } from '@/test/contract';
import { granted, notifications, PUSH_TOKEN, undetermined } from '@/test/push';
import { networkDown, reply, serveApi, servedRequests, type Served } from '@/test/render';

const ali = { id: 1, name: 'Ali Raza', email: 'ali@example.com', phone_number: '03001234567', address: 'House 1' };
const tokens = { token: 'access-token', refreshToken: 'refresh-token', expiresAt: Math.floor(Date.now() / 1000) + 3600 };
const ENCODED = '/api/push/devices/ExponentPushToken%5Btest-phone-0001%5D';

const registered = { registered: true, orders: 0 };
const registrations = () => servedRequests().filter((entry) => entry.method === 'POST' && entry.url.pathname === '/api/push/devices');
const unsubscribes = () => servedRequests().filter((entry) => entry.method === 'DELETE' && entry.url.pathname.startsWith('/api/push/devices/'));
const asked = (entry: Served) => `${entry.method} ${entry.url.pathname}`;

beforeEach(() => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  notifications().__reset();
  notifications().__state.permission = granted;
  __resetSessionForTests();
  __resetPushForTests();
  __resetPushSettingsForTests();
  onlineManager.setOnline(true);
});

test('registers this phone: its Expo token, the platform and the version, without a bearer when logged out', async () => {
  serveApi({ 'POST /api/push/devices': registered });
  await expect(syncPush('launch')).resolves.toBe('registered');
  const [sent] = registrations();
  expect(sent.body).toEqual({ token: PUSH_TOKEN, platform: 'ios', appVersion: expect.stringMatching(/^\d+\.\d+\.\d+$/) });
  expect(requestErrors('/api/push/devices', 'POST', sent.body)).toEqual([]);
  expect(responseErrors('/api/push/devices', 'POST', 200, registered)).toEqual([]);
  expect(sent.headers.get('Authorization')).toBeNull();
  expect(await SecureStore.getItemAsync('push.token')).toBe(PUSH_TOKEN);
});

test('the guest orders placed on this phone, each with its token: the newest first, at most 20', async () => {
  for (let id = 101; id <= 122; id += 1) await saveGuestToken(String(id), `${'g'.repeat(40)}${id}`);
  serveApi({ 'POST /api/push/devices': { registered: true, orders: 20 } });
  await syncPush('guest-order');
  const body = registrations()[0].body as { guestOrders: { orderId: string; guestToken: string }[] };
  expect(body.guestOrders).toHaveLength(20);
  expect(body.guestOrders[0]).toEqual({ orderId: '122', guestToken: `${'g'.repeat(40)}122` });
  expect(body.guestOrders[19].orderId).toBe('103');
  expect(requestErrors('/api/push/devices', 'POST', body)).toEqual([]);
  // The same order saved again moves to the front; a token deleted leaves the list.
  await saveGuestToken('105', 'h'.repeat(43));
  expect((await listGuestOrders())[0]).toEqual({ orderId: '105', guestToken: 'h'.repeat(43) });
  await deleteGuestToken('105');
  expect((await listGuestOrders()).map((entry) => entry.orderId)).not.toContain('105');
});

test('a login moves this phone to the customer: registered again with the bearer token', async () => {
  serveApi({ 'POST /api/push/devices': registered, 'POST /api/auth/user-login': { user: ali, ...tokens } });
  await startPush();
  expect(registrations()).toHaveLength(1);
  await login('ali@example.com', 'password123');
  await waitFor(() => expect(registrations()).toHaveLength(2));
  expect(registrations()[1].headers.get('Authorization')).toBe('Bearer access-token');
  expect(requestErrors('/api/push/devices', 'POST', registrations()[1].body)).toEqual([]);
});

test('logout unsubscribes this phone (the token URL-encoded) before the session ends', async () => {
  await saveSession(tokens);
  serveApi({ 'POST /api/push/devices': registered, 'DELETE /api/push/devices': {}, 'POST /api/auth/logout': { success: true } });
  await syncPush('launch');
  await logout();
  const order = servedRequests().map(asked);
  expect(order).toEqual(['POST /api/push/devices', `DELETE ${ENCODED}`, 'POST /api/auth/logout']);
  expect(unsubscribes()[0].headers.get('Authorization')).toBeNull();
  expect(responseErrors('/api/push/devices/{token}', 'DELETE', 200, {})).toEqual([]);
  expect(await SecureStore.getItemAsync('push.token')).toBeNull();
  expect(sessionStatus()).toBe('signedOut');
});

test('the switch off: unsubscribed, and nothing registered at the next launch', async () => {
  serveApi({ 'POST /api/push/devices': registered, 'DELETE /api/push/devices': {} });
  await syncPush('launch');
  setPushEnabled(false);
  await unsubscribePush();
  expect(unsubscribes().map((entry) => entry.url.pathname)).toEqual([ENCODED]);
  await expect(syncPush('launch')).resolves.toBe('off');
  expect(registrations()).toHaveLength(1);
});

test('offline, the DELETE is kept and sent first once the server answers again', async () => {
  serveApi({ 'POST /api/push/devices': registered });
  await syncPush('launch');
  serveApi({ 'DELETE /api/push/devices': networkDown });
  setPushEnabled(false);
  await unsubscribePush();
  expect(await SecureStore.getItemAsync('push.pendingDelete')).toBe(PUSH_TOKEN);

  serveApi({ 'DELETE /api/push/devices': {}, 'POST /api/push/devices': registered });
  setPushEnabled(true);
  await syncPush('online');
  expect(servedRequests().map(asked)).toEqual([`DELETE ${ENCODED}`, 'POST /api/push/devices']);
  expect(await SecureStore.getItemAsync('push.pendingDelete')).toBeNull();
});

test('no permission: no token asked for, nothing sent', async () => {
  notifications().__state.permission = undetermined;
  serveApi({ 'POST /api/push/devices': registered });
  await expect(syncPush('launch')).resolves.toBe('no-permission');
  expect(notifications().getExpoPushTokenAsync).not.toHaveBeenCalled();
  expect(servedRequests()).toEqual([]);
});

test('no token (no connection, no Google Play services): nothing sent, no error', async () => {
  notifications().__state.tokenError = new Error('Network request failed');
  serveApi({ 'POST /api/push/devices': registered });
  await expect(syncPush('launch')).resolves.toBe('no-token');
  expect(servedRequests()).toEqual([]);
});

test('offline registration is silent, and done again when the phone is back online', async () => {
  serveApi({ 'POST /api/push/devices': networkDown });
  await startPush();
  expect(registrations()).toHaveLength(1);
  serveApi({ 'POST /api/push/devices': registered });
  onlineManager.setOnline(false);
  onlineManager.setOnline(true);
  await waitFor(() => expect(registrations()).toHaveLength(1));
  expect(await SecureStore.getItemAsync('push.token')).toBe(PUSH_TOKEN);
});

test('a new device token registers again; the same one reported again does not', async () => {
  serveApi({ 'POST /api/push/devices': registered });
  await startPush();
  notifications().__emitToken('device-1'); // reported while asking for the Expo token
  notifications().__emitToken('device-1');
  expect(registrations()).toHaveLength(1);
  notifications().__emitToken('device-2');
  await waitFor(() => expect(registrations()).toHaveLength(2));
});

test('a session the server refuses (401): the phone is registered again without it', async () => {
  await saveSession(tokens);
  serveApi({
    'POST /api/push/devices': (_url: URL, request: Served) => (request.headers.get('Authorization') ? reply(401, { error: 'Unauthorized' }) : registered),
    'POST /api/auth/refresh': reply(401, { error: 'Invalid refresh token' }),
  });
  await expect(syncPush('launch')).resolves.toBe('registered');
  expect(sessionStatus()).toBe('signedOut');
  const last = registrations().at(-1)!;
  expect(last.headers.get('Authorization')).toBeNull();
});

test('a closed account: no DELETE (the server removed its devices), the token forgotten on the phone', async () => {
  await saveSession(tokens);
  serveApi({ 'POST /api/push/devices': registered, 'DELETE /api/account': { message: 'Your account has been closed.' } });
  await syncPush('launch');
  await deleteAccount('password123');
  expect(unsubscribes()).toEqual([]);
  expect(await SecureStore.getItemAsync('push.token')).toBeNull();
  await forgetPushToken();
  await unsubscribePush(); // nothing left to unsubscribe
  expect(unsubscribes()).toEqual([]);
});

test('the token is never logged or reported whole: masked as the website does', async () => {
  expect(maskedPushToken(PUSH_TOKEN)).toBe('ExponentPushToken[test…]');
  expect(withoutPushTokens(`DELETE ${ENCODED} -> 429`)).toBe('DELETE /api/push/devices/ExponentPushToken[test…] -> 429');
  expect(scrubText(`Expo said ${PUSH_TOKEN} is gone`)).toBe('Expo said ExponentPushToken[test…] is gone');

  serveApi({ 'POST /api/push/devices': registered, 'DELETE /api/push/devices': reply(429, { error: 'Too many requests' }) });
  await syncPush('launch');
  (Sentry.addBreadcrumb as jest.Mock).mockClear();
  await unsubscribePush();
  const reported = JSON.stringify((Sentry.addBreadcrumb as jest.Mock).mock.calls);
  expect(reported).toContain('ExponentPushToken[test…]');
  expect(reported).not.toContain('test-phone-0001');
});
