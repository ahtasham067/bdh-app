import * as SecureStore from 'expo-secure-store';

import { userMessage } from '@/api/errors';
import { changePassword, deleteAccount, forgotPassword, login, logout, register, resetPassword } from '@/auth/account';
import { forgetAccountData, watchSession } from '@/auth/accountData';
import { saveSession, sessionStatus, __resetSessionForTests } from '@/auth/session';
import { addToCart, readCart } from '@/cart/cart';
import { appStore } from '@/storage/kv';
import { reply, serveApi, servedRequests, testQueryClient } from '@/test/render';

const ali = { id: 1, name: 'Ali Raza', email: 'ali@example.com', phone_number: '03001234567', address: 'House 1' };
const tokens = { token: 'access-token', refreshToken: 'refresh-token', expiresAt: Math.floor(Date.now() / 1000) + 3600 };

beforeEach(() => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  __resetSessionForTests();
  appStore.remove('cart');
});

test('logging in keeps the tokens in the secure store', async () => {
  serveApi({ 'POST /api/auth/user-login': { user: ali, ...tokens } });
  expect(await login('ali@example.com', 'password123')).toEqual(ali);
  expect(servedRequests()[0].body).toEqual({ emailOrPhone: 'ali@example.com', password: 'password123' });
  expect(sessionStatus()).toBe('signedIn');
  expect(await SecureStore.getItemAsync('auth.token')).toBe('access-token');
});

test('a wrong password says the server’s words, and no session starts', async () => {
  serveApi({ 'POST /api/auth/user-login': reply(401, { message: 'Invalid email/phone number or password' }) });
  const failure = await login('ali@example.com', 'nope').catch((error) => error);
  expect(userMessage(failure, { action: 'log in' })).toBe('Invalid email/phone number or password.');
  expect(sessionStatus()).not.toBe('signedIn');
});

test('registering logs in at once', async () => {
  serveApi({ 'POST /api/auth/user-register': reply(201, { user: ali, ...tokens }) });
  await register({ name: 'Ali Raza', email: 'ali@example.com', phone: '0300 1234567', address: 'House 1', password: 'password123' });
  expect(servedRequests()[0].body).toMatchObject({ name: 'Ali Raza', phone: '0300 1234567' });
  expect(sessionStatus()).toBe('signedIn');
});

test('logout ends the session on the server with the token, forgets the customer’s data, keeps the cart', async () => {
  await saveSession(tokens);
  addToCart({ id: 7, product_id: 7, name: 'Red Notebook', price: '120' }, 1);
  const client = testQueryClient();
  client.setQueryData(['me'], ali);
  client.setQueryData(['orders'], { pages: [] });
  client.setQueryData(['list', {}], { pages: [] });
  const stop = watchSession(client);
  serveApi({ 'POST /api/auth/logout': { success: true } });
  await logout();
  expect(servedRequests()[0].headers.get('Authorization')).toBe('Bearer access-token');
  expect(sessionStatus()).toBe('signedOut');
  expect(await SecureStore.getItemAsync('auth.token')).toBeNull();
  expect(client.getQueryData(['me'])).toBeUndefined();
  expect(client.getQueryData(['orders'])).toBeUndefined();
  expect(client.getQueryData(['list', {}])).toBeDefined();
  expect(readCart()).toHaveLength(1);
  stop();
});

test('logout offline still forgets the session on the phone', async () => {
  await saveSession(tokens);
  serveApi({});
  global.fetch = jest.fn(async () => {
    throw new TypeError('Network request failed');
  }) as unknown as typeof fetch;
  await logout();
  expect(sessionStatus()).toBe('signedOut');
});

test('a wrong current password (401) keeps the session: it is not a dead session', async () => {
  await saveSession(tokens);
  serveApi({
    'POST /api/auth/change-password': reply(401, { message: 'Current password is incorrect' }),
    'POST /api/auth/refresh': { ...tokens, token: 'other' },
  });
  const failure = await changePassword('wrong', 'newpassword1').catch((error) => error);
  expect(userMessage(failure, { action: 'change your password' })).toBe('Current password is incorrect.');
  expect(sessionStatus()).toBe('signedIn');
  expect(servedRequests().some((entry) => entry.url.pathname === '/api/auth/refresh')).toBe(false);
  expect(servedRequests()[0].body).toEqual({ current_password: 'wrong', new_password: 'newpassword1' });
});

test('closing the account: a wrong password keeps it; the right one ends the session without a logout call', async () => {
  await saveSession(tokens);
  serveApi({ 'DELETE /api/account': reply(401, { message: 'Password is incorrect' }) });
  const failure = await deleteAccount('wrong').catch((error) => error);
  expect(userMessage(failure, { action: 'delete your account' })).toBe('Password is incorrect.');
  expect(sessionStatus()).toBe('signedIn');
  serveApi({ 'DELETE /api/account': { message: 'Your account has been closed.' } });
  expect(await deleteAccount('password123')).toBe('Your account has been closed.');
  expect(servedRequests()[0].body).toEqual({ password: 'password123' });
  expect(servedRequests().some((entry) => entry.url.pathname === '/api/auth/logout')).toBe(false);
  expect(sessionStatus()).toBe('signedOut');
});

test('forgot and reset password send the website’s fields and return the server’s words', async () => {
  serveApi({
    'POST /api/auth/forgot-password': { message: 'If an account exists with that email, a reset link has been sent.' },
    'POST /api/auth/reset-password': { message: 'Password has been reset successfully' },
  });
  expect(await forgotPassword('ali@example.com')).toBe('If an account exists with that email, a reset link has been sent.');
  expect(await resetPassword('tok-1', 'newpassword1')).toBe('Password has been reset successfully');
  expect(servedRequests()[1].body).toEqual({ token: 'tok-1', new_password: 'newpassword1' });
});

test('forgetting the account data leaves the catalog', () => {
  const client = testQueryClient();
  client.setQueryData(['my-order', '12'], { id: '12' });
  client.setQueryData(['addresses'], []);
  client.setQueryData(['product', 'pen'], { id: 1 });
  forgetAccountData(client);
  expect(client.getQueryData(['my-order', '12'])).toBeUndefined();
  expect(client.getQueryData(['addresses'])).toBeUndefined();
  expect(client.getQueryData(['product', 'pen'])).toBeDefined();
});
