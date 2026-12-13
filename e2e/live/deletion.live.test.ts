// Closing an account, live against the test stack with the app's own functions: the account is closed,
// its sessions and phones go with it, and its email and phone can make a new account
// (docs/plans/live-api-e2e.md).
import * as Notifications from 'expo-notifications';

import { serverMessage } from '@/api/errors';
import { apiBaseUrl, appHeaders } from '@/api/http';
import { deleteAccount, login, register } from '@/auth/account';
import { loadSession, sessionStatus } from '@/auth/session';
import { syncPush, __resetPushForTests } from '@/push/register';
import type { NotificationsMock } from '@/test/push';

import { freshEmail, freshPhone, freshStack, pushDevices } from './stack';

const TOKEN = 'ExponentPushToken[bdh-live-phone]';
const customer = { name: 'Live Leaver', email: freshEmail('leaver'), phone: freshPhone(), address: '4 Davis Road', password: 'leaver-pass-123' };
const mock = (Notifications as unknown as NotificationsMock).__state;

beforeAll(async () => {
  await freshStack();
  mock.permission = { status: 'granted', granted: true, canAskAgain: true, expires: 'never' };
}, 120_000);

afterAll(() => __resetPushForTests());

test('the account is closed: its sessions and phones go, its email and phone are free again', async () => {
  const { id } = await register(customer);
  expect(await syncPush('login')).toBe('registered');
  expect((await pushDevices()).find((device) => device.token === TOKEN)).toMatchObject({ userId: id });
  const old = (await loadSession())!;

  const wrong = await deleteAccount('not-the-password').catch((error: unknown) => error);
  expect(wrong).toMatchObject({ status: 401 });
  expect(sessionStatus()).toBe('signedIn');

  expect(await deleteAccount(customer.password)).toEqual(expect.any(String));
  expect(sessionStatus()).toBe('signedOut');

  // The old session is over on the server: its access token and its refresh token are refused.
  const me = await fetch(`${apiBaseUrl()}/api/me`, { headers: { ...appHeaders(), Authorization: `Bearer ${old.token}` } });
  expect(me.status).toBe(401);
  const refresh = await fetch(`${apiBaseUrl()}/api/auth/refresh`, {
    method: 'POST',
    headers: { ...appHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken: old.refreshToken }),
  });
  expect(refresh.status).toBe(401);

  const refused = await login(customer.email, customer.password).catch((error: unknown) => error);
  expect(refused).toMatchObject({ status: 401 });
  expect(serverMessage(refused)).toBe('Invalid email/phone number or password');
  expect((await pushDevices()).find((device) => device.token === TOKEN)).toBeUndefined();

  const again = await register(customer);
  expect(again.id).not.toBe(id);
  expect(again).toMatchObject({ email: customer.email, phone_number: customer.phone });
});
