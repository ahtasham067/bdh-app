// The payment rules without a screen: what an answer shows, when the screen asks again, one tap = one
// attempt, the only page ever opened, and what is kept on the phone.
import * as WebBrowser from 'expo-web-browser';
import { Linking } from 'react-native';

import { cancelPayment, fetchPayment, type PaymentState } from '@/api/payments';
import { forgetAccountData } from '@/auth/accountData';
import { addToCart, clearCart, readCart } from '@/cart/cart';
import { NoBrowserError, openPayPage, payPageUrl } from '@/payments/payPage';
import { cartGivenBack, forgetPayment, giveCartBack, MAX_PENDING, PENDING_KEY, pendingPayments, rememberPayment } from '@/payments/pending';
import { KEEP_KEY_MS, requestStart, startPayment, startRequested, takeStartRequest, __resetStartsForTests } from '@/payments/start';
import { heldUntil, isReleased, isSettled, mayStart, nextCheck, paymentView } from '@/payments/state';
import { appStore } from '@/storage/kv';
import { requestErrors, responseErrors } from '@/test/contract';
import { networkDown, reply, serveApi, servedRequests, testQueryClient } from '@/test/render';

jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn(async () => ({ type: 'dismiss' })) }));
const openAuth = WebBrowser.openAuthSessionAsync as jest.Mock;

const NOW = Date.parse('2026-12-30T10:00:00Z');
const state = (changes: Partial<PaymentState> = {}): PaymentState => ({
  orderId: '128',
  paymentStatus: 'pending_payment',
  total: 840,
  expiresAt: '2026-12-30T10:30:00Z',
  canRetry: true,
  lastAttempt: null,
  processing: false,
  ...changes,
});
const tried = (status: string, changes: Partial<PaymentState> = {}) => state({ lastAttempt: { status }, ...changes });
const guest = { orderId: '128', guestToken: 'g'.repeat(43) };
const sleep = jest.fn(async () => {});
const line = (id: number, quantity = 1) => ({ id, product_id: id, name: `Product ${id}`, price: '100', quantity });

beforeEach(() => {
  __resetStartsForTests();
  appStore.remove(PENDING_KEY);
  clearCart();
  sleep.mockClear();
  openAuth.mockReset().mockResolvedValue({ type: 'dismiss' });
});

test('what each answer shows, and whether another payment may start', () => {
  const cases: [PaymentState, string, boolean][] = [
    [state(), 'toPay', true],
    [tried('failed'), 'notCompleted', true],
    [tried('cancelled'), 'notCompleted', true],
    [tried('failed', { canRetry: false }), 'notCompleted', false],
    [tried('initiated', { outcome: 'unpaid' }), 'notCompleted', true],
    // It may have gone through: never a second payment.
    [tried('initiated'), 'unconfirmed', false],
    [tried('initiated', { outcome: 'error' }), 'unconfirmed', false],
    [tried('initiated', { outcome: 'open', processing: true }), 'processing', false],
    [tried('paid', { paymentStatus: 'paid', canRetry: false }), 'paid', false],
    [tried('cancelled', { paymentStatus: 'cancelled', canRetry: false }), 'cancelled', false],
    [tried('failed', { paymentStatus: 'failed', canRetry: false }), 'failed', false],
    [state({ paymentStatus: 'expired', canRetry: false }), 'expired', false],
  ];
  for (const [answer, view, start] of cases) {
    expect(paymentView(answer)).toBe(view);
    expect(mayStart(answer)).toBe(start);
    expect(isSettled(answer)).toBe(answer.paymentStatus !== 'pending_payment');
    expect(isReleased(answer)).toBe(['cancelled', 'failed', 'expired'].includes(view));
  }
});

test('when the screen asks again: soon at first, then every 2 minutes; at the deadline; never once settled', () => {
  const open = tried('initiated', { processing: true });
  expect([1, 2, 3, 4, 5, 9].map((answers) => nextCheck(open, answers, NOW))).toEqual([5_000, 10_000, 20_000, 40_000, 120_000, 120_000]);
  // Nothing under way: only when the time is up.
  expect(nextCheck(state(), 0, NOW)).toBe(30 * 60_000 + 1_000);
  expect(nextCheck(state(), 0, NOW + 30 * 60_000)).toBe(120_000);
  expect(nextCheck(state({ expiresAt: null }), 0, NOW)).toBe(false);
  expect(nextCheck(state({ paymentStatus: 'paid' }), 0, NOW)).toBe(false);
  expect(heldUntil('2026-12-30T10:30:00Z')).toBe('3:30 pm');
  expect(heldUntil(null)).toBeNull();
});

test('a start: the order and its proof in the body, its own Idempotency-Key, as the contract says', async () => {
  serveApi({ 'POST /api/payments/start': { reference: 'BDH-128-AB', redirectUrl: 'https://www.example.com/payment/open?s=v1.a' } });
  await expect(startPayment(guest)).resolves.toBe('https://www.example.com/payment/open?s=v1.a');
  await startPayment({ orderId: '128', guestToken: null });
  const [first, second] = servedRequests();
  expect(first.body).toEqual({ orderId: '128', guestToken: guest.guestToken });
  expect(requestErrors('/api/payments/start', 'POST', first.body)).toEqual([]);
  expect(first.url.search).toBe('');
  expect(first.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
  expect(second.body).toEqual({ orderId: '128' });
  expect(second.headers.get('Idempotency-Key')).not.toBe(first.headers.get('Idempotency-Key'));
});

test('no answer: the same key after 1, 3 and 9 s, and for the next tap within 5 minutes', async () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(NOW);
  serveApi({ 'POST /api/payments/start': networkDown });
  await expect(startPayment(guest, sleep)).rejects.toThrow();
  expect(sleep.mock.calls).toEqual([[1_000], [3_000], [9_000]]);
  const keys = () => [...new Set(servedRequests().map((entry) => entry.headers.get('Idempotency-Key')))];
  const [key] = keys();
  expect(keys()).toHaveLength(1);
  const link = { redirectUrl: 'https://www.example.com/payment/open?s=v1.a' };
  serveApi({ 'POST /api/payments/start': networkDown });
  clock.mockReturnValue(NOW + KEEP_KEY_MS - 1);
  await expect(startPayment(guest, sleep)).rejects.toThrow();
  expect(keys()).toEqual([key]);
  // Too old for its link to open: a new attempt.
  serveApi({ 'POST /api/payments/start': link });
  clock.mockReturnValue(NOW + KEEP_KEY_MS + 1);
  await startPayment(guest, sleep);
  expect(keys()).not.toEqual([key]);
  clock.mockRestore();
});

test('a refusal ends the tap: not sent again, and the next one has a new key', async () => {
  serveApi({ 'POST /api/payments/start': reply(409, { code: 'already_paid', message: 'This order is already paid.' }) });
  await expect(startPayment(guest, sleep)).rejects.toMatchObject({ status: 409, code: 'already_paid' });
  await expect(startPayment(guest, sleep)).rejects.toMatchObject({ status: 409 });
  expect(sleep).not.toHaveBeenCalled();
  const [first, second, ...more] = servedRequests();
  expect(more).toEqual([]);
  expect(second.headers.get('Idempotency-Key')).not.toBe(first.headers.get('Idempotency-Key'));
});

test('a status answer the app doesn’t know is an error, never paid or unpaid', async () => {
  const answer = { ...state(), paymentMethod: 'payfast_card' };
  expect(responseErrors('/api/payments/status', 'POST', 200, answer)).toEqual([]);
  serveApi({ 'POST /api/payments/status': answer, 'POST /api/payments/cancel': { ...answer, paymentStatus: 'settled' } });
  await expect(fetchPayment(guest)).resolves.toEqual(state());
  expect(servedRequests()[0].body).toEqual({ orderId: '128', guestToken: guest.guestToken, check: true });
  expect(requestErrors('/api/payments/status', 'POST', servedRequests()[0].body)).toEqual([]);
  await expect(cancelPayment(guest)).rejects.toThrow('no payment status');
});

test('only the website’s payment page opens, on the app’s own website address', async () => {
  expect(payPageUrl('http://localhost:3000/payment/open?s=v1.a-b_c.d')).toBe('https://www.example.com/payment/open?s=v1.a-b_c.d');
  for (const bad of [
    'https://evil.example/pay',
    'https://evil.example/payment/open?s=a&next=//evil',
    'javascript:alert(1)',
    'bdh://payment/open?s=a',
    'https://www.example.com/payment/open',
    '',
  ]) {
    expect(payPageUrl(bad)).toBeNull();
    await expect(openPayPage(bad)).rejects.toThrow();
  }
  expect(openAuth).not.toHaveBeenCalled();
  await openPayPage('https://www.example.com/payment/open?s=v1.a');
  expect(openAuth).toHaveBeenCalledWith('https://www.example.com/payment/open?s=v1.a', 'bdh://payment', { preferEphemeralSession: true });
});

test('no in-app browser: the phone’s own; none at all is said', async () => {
  openAuth.mockRejectedValue(new Error('No matching browser activity found'));
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await openPayPage('https://www.example.com/payment/open?s=v1.a');
  expect(open).toHaveBeenCalledWith('https://www.example.com/payment/open?s=v1.a');
  open.mockRejectedValue(new Error('no app'));
  await expect(openPayPage('https://www.example.com/payment/open?s=v1.a')).rejects.toBeInstanceOf(NoBrowserError);
  open.mockRestore();
});

test('asking for a payment to be started works once, and only from the app', () => {
  requestStart('128');
  expect(startRequested('128')).toBe(true);
  expect(takeStartRequest('128')).toBe(true);
  expect(takeStartRequest('128')).toBe(false);
});

test('kept on the phone: the number, who placed it and its cart; newest first, at most five', () => {
  for (const id of ['1', '2', '3', '4', '5', '6']) rememberPayment({ orderId: id, guest: id === '6', lines: [line(Number(id))] });
  expect(pendingPayments().map((entry) => entry.orderId)).toEqual(['6', '5', '4', '3', '2']);
  expect(pendingPayments()).toHaveLength(MAX_PENDING);
  // Started again: moved to the front, its cart kept.
  rememberPayment({ orderId: '4', guest: false });
  expect(pendingPayments()[0]).toEqual({ orderId: '4', guest: false, lines: [line(4)] });
  expect(Object.keys(JSON.parse(appStore.getString(PENDING_KEY)!)[0]).sort()).toEqual(['guest', 'lines', 'orderId']);
  forgetPayment('4');
  expect(pendingPayments().map((entry) => entry.orderId)).toEqual(['6', '5', '3', '2']);
  // Logging out forgets the customer's, not the guest's.
  forgetAccountData(testQueryClient());
  expect(pendingPayments().map((entry) => entry.orderId)).toEqual(['6']);
});

test('what can’t be read counts as nothing kept', () => {
  for (const bad of ['{', '{}', '[null, {"orderId": "../1"}, {"orderId": 5}]']) {
    appStore.set(PENDING_KEY, bad);
    expect(pendingPayments()).toEqual([]);
  }
});

test('a released order’s items go back into the cart once, beside what is there now', () => {
  rememberPayment({ orderId: '128', guest: true, lines: [line(1, 2), line(2, 3)] });
  addToCart(line(2), 1);
  addToCart(line(9), 1);
  giveCartBack('128');
  expect(readCart().map((entry) => [entry.id, entry.quantity])).toEqual([
    [2, 1],
    [9, 1],
    [1, 2],
  ]);
  expect(cartGivenBack('128')).toBe(true);
  expect(pendingPayments()).toEqual([]);
  clearCart();
  giveCartBack('128');
  expect(readCart()).toEqual([]);
});
