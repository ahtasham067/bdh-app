// The customer's account, live against the test stack with the app's own functions: register, the
// session and its refresh, log out and in, forgotten and changed passwords, saved addresses
// (docs/plans/live-api-e2e.md).
import { fetchAddresses, fetchMe, removeAddress, saveAddress, setAddressCity } from '@/api/checkout';
import { ApiError, serverMessage } from '@/api/errors';
import { apiBaseUrl, appHeaders } from '@/api/http';
import { changePassword, forgotPassword, login, logout, register, resetPassword } from '@/auth/account';
import { loadSession, saveSession, sessionStatus } from '@/auth/session';

import { answerCount } from './recorder';
import { emailsTo, freshEmail, freshPhone, freshStack } from './stack';

const first = { name: 'Live Customer', email: freshEmail('account'), phone: freshPhone(), address: '12 Mall Road', password: 'first-pass-123' };
let password = first.password;

/** The refresh token's own answer, sent as the app's session code sends it. */
const refreshWith = (refreshToken: string) =>
  fetch(`${apiBaseUrl()}/api/auth/refresh`, {
    method: 'POST',
    headers: { ...appHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });

beforeAll(async () => {
  await freshStack();
}, 120_000);

test('register: the customer is logged in, and the server knows them', async () => {
  const customer = await register(first);
  expect(customer).toMatchObject({ email: first.email, phone_number: first.phone });
  expect(sessionStatus()).toBe('signedIn');
  expect(await fetchMe()).toMatchObject({ id: customer.id, name: first.name, address: first.address });
});

test('a refused access token is refreshed once with the refresh token, and the request goes through', async () => {
  const session = (await loadSession())!;
  await saveSession({ ...session, token: 'expired-or-forged-token' });
  const refreshes = answerCount('POST', '/api/auth/refresh');
  expect((await fetchMe()).email).toBe(first.email);
  expect(answerCount('POST', '/api/auth/refresh') - refreshes).toBe(1);
  const renewed = (await loadSession())!;
  expect(renewed.token).not.toBe('expired-or-forged-token');
  expect(renewed.refreshToken).not.toBe(session.refreshToken);
});

test('log out: the phone forgets the session and the server ends it', async () => {
  const { refreshToken } = (await loadSession())!;
  expect(refreshToken).toEqual(expect.any(String));
  await logout();
  expect(sessionStatus()).toBe('signedOut');
  expect(await loadSession()).toBeNull();
  expect((await refreshWith(refreshToken as string)).status).toBe(401);
});

test('log in by email and by phone; a wrong password is refused with the website’s words', async () => {
  expect((await login(first.email, password)).email).toBe(first.email);
  await logout();
  expect((await login(first.phone, password)).email).toBe(first.email);
  await logout();
  const refusal = await login(first.email, 'not-the-password').catch((error: unknown) => error);
  expect(refusal).toBeInstanceOf(ApiError);
  expect(refusal).toMatchObject({ status: 401 });
  expect(serverMessage(refusal)).toBe('Invalid email/phone number or password');
  expect(sessionStatus()).toBe('signedOut');
});

test('forgotten password: the emailed link’s token sets a new one, once', async () => {
  expect(await forgotPassword(first.email)).toEqual(expect.any(String));
  const [email] = await emailsTo(first.email);
  expect(email).toMatchObject({ subject: 'Reset your password' });
  const token = decodeURIComponent(/reset-password\?token=([^"&\s]+)/.exec(email.html ?? '')?.[1] ?? '');
  expect(token).not.toBe('');

  expect(await resetPassword(token, 'second-pass-456')).toEqual(expect.any(String));
  password = 'second-pass-456';
  await expect(resetPassword(token, 'third-pass-789')).rejects.toMatchObject({ status: 422 });
  await expect(login(first.email, first.password)).rejects.toMatchObject({ status: 401 });
  expect((await login(first.email, password)).email).toBe(first.email);
});

test('change password: a wrong current password keeps the session; the right one changes it', async () => {
  const refusal = await changePassword('not-the-password', 'fourth-pass-000').catch((error: unknown) => error);
  expect(refusal).toMatchObject({ status: 401 });
  expect(serverMessage(refusal)).toBe('Current password is incorrect');
  expect(sessionStatus()).toBe('signedIn');

  expect(await changePassword(password, 'fourth-pass-000')).toEqual(expect.any(String));
  password = 'fourth-pass-000';
  await logout();
  await expect(login(first.email, 'second-pass-456')).rejects.toMatchObject({ status: 401 });
  expect((await login(first.email, password)).email).toBe(first.email);
});

test('saved addresses: save, give a city, list, remove', async () => {
  const saved = await saveAddress({ label: 'Home', address: '12 Mall Road', city: 'Live Lahore' });
  expect(saved).toMatchObject({ label: 'Home', address: '12 Mall Road', city: 'Live Lahore' });
  expect(await setAddressCity(saved.id, 'Live Multan')).toMatchObject({ id: saved.id, city: 'Live Multan' });
  expect(await fetchAddresses()).toEqual([expect.objectContaining({ id: saved.id, city: 'Live Multan' })]);
  await removeAddress(saved.id);
  expect(await fetchAddresses()).toEqual([]);
  await logout();
});
