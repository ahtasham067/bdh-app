// The app opened again after it was closed while a customer paid, and the return link of PayFast's page.
import { act, render } from '@testing-library/react-native';
import * as Linking from 'expo-linking';

import { loadSession, saveSession, __resetSessionForTests } from '@/auth/session';
import { redirectSystemPath } from '@/navigation/incomingLink';
import { PaymentObserver, __resetPaymentObserverForTests } from '@/payments/PaymentObserver';
import { PENDING_KEY, rememberPayment, showPayment } from '@/payments/pending';
import { startRequested } from '@/payments/start';
import { appStore } from '@/storage/kv';
import { notifications, pushNotification, tapOn } from '@/test/push';

jest.mock('expo-router', () => ({ router: { navigate: jest.fn() }, useRootNavigationState: () => ({ key: 'root' }) }));
const { router } = jest.requireMock('expo-router') as { router: { navigate: jest.Mock } };
jest.mock('expo-linking', () => ({ getInitialURL: jest.fn(async () => null) }));
const initialUrl = Linking.getInitialURL as jest.Mock;

const launch = async () => {
  await render(<PaymentObserver />);
  await act(async () => {});
};

beforeEach(async () => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  __resetSessionForTests();
  await loadSession();
  __resetPaymentObserverForTests();
  notifications().__reset();
  appStore.remove(PENDING_KEY);
  router.navigate.mockReset();
  initialUrl.mockReset().mockResolvedValue(null);
});

test('nothing under way: the app opens as usual', async () => {
  await launch();
  expect(router.navigate).not.toHaveBeenCalled();
});

test('killed while paying: the newest payment opens, once, and starts nothing', async () => {
  rememberPayment({ orderId: '127', guest: true, lines: [] });
  rememberPayment({ orderId: '128', guest: true, lines: [] });
  await launch();
  await launch();
  expect(router.navigate.mock.calls).toEqual([['/payment/128']]);
  expect(startRequested('128')).toBe(false);
});

test('a customer’s payment only while logged in', async () => {
  rememberPayment({ orderId: '128', guest: false, lines: [] });
  await launch();
  expect(router.navigate).not.toHaveBeenCalled();
  __resetPaymentObserverForTests();
  await saveSession({ token: 'customer-token', expiresAt: Math.floor(Date.now() / 1000) + 3600 });
  await launch();
  expect(router.navigate).toHaveBeenCalledWith('/payment/128');
});

test('a link or a tapped notification that opened the app goes first', async () => {
  rememberPayment({ orderId: '128', guest: true, lines: [] });
  initialUrl.mockResolvedValue('bdh://products/pen');
  await launch();
  __resetPaymentObserverForTests();
  initialUrl.mockResolvedValue(null);
  notifications().__state.last = tapOn(pushNotification('Order #9 placed.', { orderId: '9', url: '/orders/9' }));
  await launch();
  expect(router.navigate).not.toHaveBeenCalled();
});

test('the return link opens the Payment screen; without a number, the payment kept on the phone, else My orders', async () => {
  const open = (path: string, initial = true) => redirectSystemPath({ path, initial });
  expect(await open('bdh://payment/128')).toBe('/payment/128');
  expect(await open('bdh://payment/128?status=paid#x')).toBe('/payment/128');
  expect(await open('bdh://payment')).toBe('/orders');
  expect(await open('bdh://payment/../orders')).toBe('/orders');
  rememberPayment({ orderId: '130', guest: true, lines: [] });
  expect(await open('bdh://payment')).toBe('/payment/130');
  expect(await open('bdh://payments')).toBe('bdh://payments');
  expect(startRequested('128')).toBe(false);
});

test('with the order’s Payment screen open already, its return link opens nothing', async () => {
  const close = showPayment('128');
  expect(await redirectSystemPath({ path: 'bdh://payment/128', initial: false })).toBeNull();
  expect(await redirectSystemPath({ path: 'bdh://payment', initial: false })).toBeNull();
  expect(await redirectSystemPath({ path: 'bdh://payment/129', initial: false })).toBe('/payment/129');
  close();
  expect(await redirectSystemPath({ path: 'bdh://payment/128', initial: false })).toBe('/payment/128');
});
