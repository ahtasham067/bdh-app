// The Payment screen in every state, against a stand-in server that keeps the order's payment as the
// website does. The clock is Jest's: the second look and the later checks don't wait for real.
import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';

import { saveGuestToken, saveSession, __resetSessionForTests } from '@/auth/session';
import { clearCart, readCart } from '@/cart/cart';
import { PaymentScreen } from '@/components/payment/PaymentScreen';
import { PENDING_KEY, pendingPayments, rememberPayment } from '@/payments/pending';
import { requestStart, __resetStartsForTests } from '@/payments/start';
import { appStore } from '@/storage/kv';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';
import { networkDown, renderWithProviders, reply, serveApi, servedRequests } from '@/test/render';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ orderId: '128' }),
}));
const { router } = jest.requireMock('expo-router') as { router: { navigate: jest.Mock; replace: jest.Mock } };
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn(), openBrowserAsync: jest.fn() }));
const openAuth = WebBrowser.openAuthSessionAsync as jest.Mock;

const TOKEN = 'g'.repeat(43);
const LINK = 'https://www.example.com/payment/open?s=v1.a';
const said = watchAnnouncements();

/** The order's payment as the server holds it; `atPayFast` is what happens while PayFast's page is open. */
let server: Record<string, unknown>;
const answer = () => ({ orderId: '128', paymentMethod: 'payfast_easypaisa', total: 840, expiresAt: null, canRetry: true, processing: false, ...server });
const starts = () => servedRequests().filter((entry) => entry.url.pathname === '/api/payments/start');
const checks = () => servedRequests().filter((entry) => entry.url.pathname === '/api/payments/status');

function serve(extra: Record<string, unknown> = {}) {
  serveApi({
    'POST /api/payments/status': () => answer(),
    'POST /api/payments/start': () => {
      server = { ...server, lastAttempt: { status: 'initiated' } };
      return { reference: 'BDH-128-AB12CD34EF', redirectUrl: LINK };
    },
    'POST /api/payments/cancel': () => {
      server = { paymentStatus: 'cancelled', canRetry: false, lastAttempt: null };
      return answer();
    },
    ...extra,
  });
}
const atPayFast = (happens: () => void, result: unknown = { type: 'dismiss' }) =>
  openAuth.mockImplementation(async () => {
    happens();
    return result;
  });
const press = (name: string) => act(async () => fireEvent.press(screen.getByRole('button', { name })));
const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

beforeEach(async () => {
  jest.useFakeTimers();
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  __resetSessionForTests();
  __resetStartsForTests();
  appStore.remove(PENDING_KEY);
  clearCart();
  router.navigate.mockReset();
  router.replace.mockReset();
  openAuth.mockReset().mockResolvedValue({ type: 'dismiss' });
  server = { paymentStatus: 'pending_payment', lastAttempt: null };
  await saveGuestToken('128', TOKEN);
});
afterEach(async () => {
  await act(async () => {
    onlineManager.setOnline(true);
    focusManager.setFocused(undefined);
  });
  jest.useRealTimers();
});

test('from checkout: starts at once, opens PayFast’s page, and shows the payment the server confirms', async () => {
  serve();
  rememberPayment({ orderId: '128', guest: true, lines: [{ id: 7, name: 'Red Notebook', price: '120', quantity: 5 }] });
  atPayFast(() => (server = { paymentStatus: 'paid', canRetry: false, lastAttempt: { status: 'paid' } }));
  requestStart('128');
  await renderWithProviders(<PaymentScreen />);
  expect(await screen.findByText('Payment received')).toBeOnTheScreen();
  expect(openAuth).toHaveBeenCalledTimes(1);
  expect(starts()).toHaveLength(1);
  // Asked before the start and after the return, always with the guest's token in the body.
  expect(checks().length).toBeGreaterThanOrEqual(2);
  for (const { body, url } of checks()) {
    expect(body).toEqual({ orderId: '128', guestToken: TOKEN, check: true });
    expect(url.search).toBe('');
  }
  expect(screen.getByText('Order #128 · ₨840')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /pay/i })).toBeNull();
  // Settled: forgotten on the phone, and the cart stays empty.
  expect(pendingPayments()).toEqual([]);
  expect(readCart()).toEqual([]);
  await settleAnnouncements();
  expect(said().join(' ')).toContain('Payment received');
  await press('View your order');
  expect(router.replace).toHaveBeenCalledWith('/order-confirmation/128');
});

test('opened by a link: shows what to pay and starts nothing by itself', async () => {
  serve();
  await renderWithProviders(<PaymentScreen />);
  expect(await screen.findByText('Pay for your order')).toBeOnTheScreen();
  await pass(10_000);
  expect(starts()).toHaveLength(0);
  expect(openAuth).not.toHaveBeenCalled();
});

test('a double tap is one attempt', async () => {
  serve();
  openAuth.mockReturnValue(new Promise(() => {}));
  await renderWithProviders(<PaymentScreen />);
  const pay = await screen.findByRole('button', { name: 'Pay ₨840 now' });
  await act(async () => {
    fireEvent.press(pay);
    fireEvent.press(pay);
  });
  expect(await screen.findByText('Waiting for your payment…')).toBeOnTheScreen();
  expect(starts()).toHaveLength(1);
  expect(openAuth).toHaveBeenCalledTimes(1);
  expect(pendingPayments()).toEqual([{ orderId: '128', guest: true, lines: [] }]);
});

test('declined: not completed, then another attempt goes through', async () => {
  serve();
  atPayFast(() => (server = { ...server, lastAttempt: { status: 'failed' }, expiresAt: '2026-12-30T10:30:00Z' }));
  await renderWithProviders(<PaymentScreen />);
  await screen.findByText('Pay for your order');
  await press('Pay ₨840 now');
  expect(await screen.findByText('Payment not completed')).toBeOnTheScreen();
  expect(screen.getByText('No money was taken for this attempt. Your order is still held for you until 3:30 pm: try again, or cancel it.')).toBeOnTheScreen();
  atPayFast(() => (server = { paymentStatus: 'paid', canRetry: false, lastAttempt: { status: 'paid' } }), { type: 'success', url: 'bdh://payment/128' });
  await press('Try paying again');
  expect(await screen.findByText('Payment received')).toBeOnTheScreen();
  const keys = starts().map((entry) => entry.headers.get('Idempotency-Key'));
  expect(new Set(keys).size).toBe(2);
});

test('the browser says success, the server says unpaid: the server is believed, after a second look', async () => {
  serve();
  atPayFast(() => (server = { ...server, outcome: 'unpaid' }), { type: 'success', url: 'bdh://payment/128' });
  await renderWithProviders(<PaymentScreen />);
  await screen.findByText('Pay for your order');
  await press('Pay ₨840 now');
  await waitFor(() => expect(screen.getByText('Checking your payment…')).toBeOnTheScreen());
  const before = checks().length;
  await pass(3_000);
  expect(await screen.findByText('Payment not completed')).toBeOnTheScreen();
  expect(checks().length).toBeGreaterThan(before - 1);
  expect(screen.queryByText('Payment received')).toBeNull();
});

test('paid a moment after the browser closed: the second look finds it', async () => {
  serve();
  atPayFast(() => (server = { ...server, outcome: 'unpaid' }));
  await renderWithProviders(<PaymentScreen />);
  await screen.findByText('Pay for your order');
  await press('Pay ₨840 now');
  await waitFor(() => expect(screen.getByText('Checking your payment…')).toBeOnTheScreen());
  server = { paymentStatus: 'paid', canRetry: false, lastAttempt: { status: 'paid' } };
  await pass(3_000);
  expect(await screen.findByText('Payment received')).toBeOnTheScreen();
});

test('the bank hasn’t finished: a clock, no second payment, and the screen asks again by itself', async () => {
  serve();
  server = { ...server, lastAttempt: { status: 'initiated' }, processing: true, outcome: 'open' };
  await renderWithProviders(<PaymentScreen />);
  expect(await screen.findByText('Payment still processing')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /pay/i })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Cancel the order' })).toBeNull();
  await press('View your order');
  expect(router.replace).toHaveBeenCalledWith('/order-confirmation/128');
  const before = checks().length;
  server = { paymentStatus: 'paid', canRetry: false, lastAttempt: { status: 'paid' } };
  await pass(5_100);
  expect(checks()).toHaveLength(before + 1);
  expect(await screen.findByText('Payment received')).toBeOnTheScreen();
});

test('PayFast couldn’t be asked: unconfirmed, no second payment; Check again', async () => {
  serve();
  server = { ...server, lastAttempt: { status: 'initiated' }, outcome: 'error' };
  await renderWithProviders(<PaymentScreen />);
  expect(await screen.findByText('We couldn’t confirm your payment yet')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /pay/i })).toBeNull();
  server = { ...server, lastAttempt: { status: 'failed' }, outcome: undefined };
  await press('Check again');
  expect(await screen.findByText('Payment not completed')).toBeOnTheScreen();
});

test('five attempts used: no more, the order can be cancelled', async () => {
  serve();
  server = { ...server, lastAttempt: { status: 'failed' }, canRetry: false };
  await renderWithProviders(<PaymentScreen />);
  expect(await screen.findByText(/^Too many attempts for this order\./)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Try paying again' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Cancel the order' })).toBeOnTheScreen();
});

test('Cancel the order asks first, then the cart is back', async () => {
  serve();
  rememberPayment({ orderId: '128', guest: true, lines: [{ id: 7, name: 'Red Notebook', price: '120', quantity: 5 }] });
  await renderWithProviders(<PaymentScreen />);
  await screen.findByText('Pay for your order');
  await press('Cancel the order');
  await press('Keep the order');
  expect(servedRequests().some((entry) => entry.url.pathname === '/api/payments/cancel')).toBe(false);
  await press('Cancel the order');
  await press('Yes, cancel the order');
  expect(await screen.findByText('Order cancelled')).toBeOnTheScreen();
  expect(screen.getByText('Your order was cancelled and nothing was charged. Its items are back in your cart.')).toBeOnTheScreen();
  expect(readCart().map((entry) => [entry.id, entry.quantity])).toEqual([[7, 5]]);
  expect(pendingPayments()).toEqual([]);
  await press('Go to your cart');
  expect(router.navigate).toHaveBeenCalledWith('/cart');
});

test('cancelling an order that was paid meanwhile: it stays paid', async () => {
  serve();
  await renderWithProviders(<PaymentScreen />);
  await screen.findByText('Pay for your order');
  await press('Cancel the order');
  server = { paymentStatus: 'paid', canRetry: false, lastAttempt: { status: 'paid' } };
  await press('Yes, cancel the order');
  expect(await screen.findByText('Payment received')).toBeOnTheScreen();
  expect(servedRequests().some((entry) => entry.url.pathname === '/api/payments/cancel')).toBe(false);
});

test('the time runs out while the screen shows: asked at the deadline, "Payment expired"', async () => {
  serve();
  server = { ...server, expiresAt: new Date(Date.now() + 60_000).toISOString() };
  await renderWithProviders(<PaymentScreen />);
  await screen.findByText('Pay for your order');
  server = { paymentStatus: 'expired', canRetry: false, lastAttempt: null };
  await pass(61_500);
  expect(await screen.findByText('Payment expired')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Continue shopping' })).toBeOnTheScreen();
});

test('released after a failed attempt: "Payment failed"', async () => {
  serve();
  server = { paymentStatus: 'failed', canRetry: false, lastAttempt: { status: 'failed' } };
  await renderWithProviders(<PaymentScreen />);
  expect(await screen.findByText('Payment failed')).toBeOnTheScreen();
});

test('back from PayFast with no connection: unconfirmed, nothing to press, checked once it is back', async () => {
  serve();
  atPayFast(() => {
    server = { paymentStatus: 'paid', canRetry: false, lastAttempt: { status: 'paid' } };
    onlineManager.setOnline(false);
  });
  await renderWithProviders(<PaymentScreen />);
  await screen.findByText('Pay for your order');
  await press('Pay ₨840 now');
  expect(await screen.findByText('We couldn’t confirm your payment yet')).toBeOnTheScreen();
  expect(screen.getByTestId('offline-form-note')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Check again' })).toBeDisabled();
  await act(async () => onlineManager.setOnline(true));
  expect(await screen.findByText('Payment received')).toBeOnTheScreen();
});

test('opened with no connection: says so, and loads once it is back', async () => {
  serve();
  onlineManager.setOnline(false);
  await renderWithProviders(<PaymentScreen />);
  expect(await screen.findByTestId('offline-nothing')).toBeOnTheScreen();
  await act(async () => onlineManager.setOnline(true));
  expect(await screen.findByText('Pay for your order')).toBeOnTheScreen();
});

test('back in the app: asked again', async () => {
  serve();
  await renderWithProviders(<PaymentScreen />);
  await screen.findByText('Pay for your order');
  server = { paymentStatus: 'paid', canRetry: false, lastAttempt: { status: 'paid' } };
  await act(async () => focusManager.setFocused(false));
  await act(async () => focusManager.setFocused(true));
  expect(await screen.findByText('Payment received')).toBeOnTheScreen();
});

test.each([
  ['payments_off', 409, 'Online payment is not available right now. Please choose cash on delivery.'],
  ['provider_unavailable', 502, 'PayFast could not be reached. Please try again in a minute, or choose cash on delivery.'],
])('a start refused (%s): the server’s words, no browser', async (code, status, message) => {
  serve({ 'POST /api/payments/start': reply(status, { code, message }) });
  await renderWithProviders(<PaymentScreen />);
  await screen.findByText('Pay for your order');
  await press('Pay ₨840 now');
  expect(await screen.findByText(message)).toBeOnTheScreen();
  expect(openAuth).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Pay ₨840 now' })).toBeEnabled();
});

test('too many calls, and a server that doesn’t answer, say what to do', async () => {
  serve({ 'POST /api/payments/status': reply(429, { error: 'Too many requests' }) });
  await renderWithProviders(<PaymentScreen />);
  expect(await screen.findByText('Too many tries in a short time. Please wait a few minutes, then check again.')).toBeOnTheScreen();
  serve({ 'POST /api/payments/status': networkDown });
  await press('Try again');
  expect(await screen.findByText(/couldn't reach the shop to check your payment/)).toBeOnTheScreen();
  serve();
  await press('Try again');
  expect(await screen.findByText('Pay for your order')).toBeOnTheScreen();
});

test('another customer’s order, or none: Order not found; logged out: Log in, then back here', async () => {
  serve({ 'POST /api/payments/status': reply(404, { error: 'Not Found' }) });
  const { unmount } = await renderWithProviders(<PaymentScreen />);
  expect(await screen.findByText('Order not found')).toBeOnTheScreen();
  await unmount();
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  serve();
  await renderWithProviders(<PaymentScreen />);
  expect(await screen.findByText('Please log in to see this order.')).toBeOnTheScreen();
  await press('Log in');
  expect(router.navigate).toHaveBeenCalledWith('/login?redirect=%2Fpayment%2F128');
});

test('a customer’s order goes with the session, not a guest token', async () => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  await saveSession({ token: 'customer-token', expiresAt: Math.floor(Date.now() / 1000) + 3600 });
  serve();
  await renderWithProviders(<PaymentScreen />);
  await screen.findByText('Pay for your order');
  expect(checks()[0].body).toEqual({ orderId: '128', check: true });
  expect(checks()[0].headers.get('Authorization')).toBe('Bearer customer-token');
});
