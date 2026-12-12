import { render } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';

import { PushObserver, refreshOrder, showPushesInForeground, __resetPushObserverForTests } from '@/push/PushObserver';
import { orderIdOf, routeOf, routeOfResponse } from '@/push/routing';
import { notifications, pushNotification, tapOn } from '@/test/push';
import { testQueryClient } from '@/test/render';

let mockNavigation: { key?: string } | undefined = { key: 'root' };
jest.mock('expo-router', () => ({
  router: { navigate: jest.fn(), push: jest.fn(), replace: jest.fn() },
  useRootNavigationState: () => mockNavigation,
}));
const { router } = jest.requireMock('expo-router') as { router: { navigate: jest.Mock } };

// The five events as the server sends them (API_CONTRACT §2): a customer's order, then a guest's.
const customer = (id: string) => ({ orderId: id, url: `/orders/${id}` });
const guest = (id: string) => ({ orderId: id, url: `/order-confirmation/${id}` });
const EVENTS = [
  'Order #123 placed. Total ₨1,250 (cash on delivery).',
  'Order #123 is confirmed.',
  'Order #123 is on the way. Tracking number LE123456789.',
  'Order #123 was delivered. Thank you!',
  'Delivery for order #123 is ₨150. Total ₨1,400.',
];

beforeEach(() => {
  mockNavigation = { key: 'root' };
  notifications().__reset();
  __resetPushObserverForTests();
  router.navigate.mockReset();
});

test.each(EVENTS)('“%s” opens the order: Order details for a customer, the confirmation for a guest', (text) => {
  expect(routeOfResponse(tapOn(pushNotification(text, customer('123'))))).toBe('/orders/123');
  expect(routeOfResponse(tapOn(pushNotification(text, guest('123'))))).toBe('/order-confirmation/123');
});

test('anything else opens Home: no url, another path, another site, a made-up id', () => {
  for (const data of [
    {},
    { url: '/products/pen' },
    { url: 'https://evil.example/orders/1' },
    { url: '//evil.example/orders/1' },
    { url: '/orders/0' },
    { url: '/orders/12/../../account' },
    null,
    'x',
  ]) {
    expect(routeOf(data)).toBe('/');
  }
  expect(orderIdOf({ orderId: '128' })).toBe('128');
  expect(orderIdOf({ orderId: 128 })).toBe('128');
  expect(orderIdOf({ orderId: '../1' })).toBeNull();
});

test('a tap on an action button is not a tap on the notification', () => {
  expect(routeOfResponse(tapOn(pushNotification(EVENTS[1], customer('9')), 'reply'))).toBeNull();
});

async function renderObserver(client = testQueryClient()) {
  await render(
    <QueryClientProvider client={client}>
      <PushObserver />
    </QueryClientProvider>,
  );
  return client;
}

test('cold start: the tap that launched the app opens its order once, then is cleared', async () => {
  notifications().__state.last = tapOn(pushNotification(EVENTS[2], customer('121'), 'launch-1'));
  await renderObserver();
  expect(router.navigate).toHaveBeenCalledWith('/orders/121');
  expect(notifications().clearLastNotificationResponse).toHaveBeenCalled();
  // The same tap heard again (the listener reports it too) opens nothing more.
  notifications().__emitResponse(tapOn(pushNotification(EVENTS[2], customer('121'), 'launch-1')));
  expect(router.navigate).toHaveBeenCalledTimes(1);
});

test('a cold start waits for the navigator before opening the order', async () => {
  mockNavigation = undefined;
  notifications().__state.last = tapOn(pushNotification(EVENTS[1], guest('128'), 'launch-2'));
  const client = await renderObserver();
  expect(router.navigate).not.toHaveBeenCalled();
  mockNavigation = { key: 'root' };
  await render(
    <QueryClientProvider client={client}>
      <PushObserver />
    </QueryClientProvider>,
  );
  expect(router.navigate).toHaveBeenCalledWith('/order-confirmation/128');
});

test('a tap from the background or the foreground opens the order; a guest’s opens its confirmation', async () => {
  await renderObserver();
  expect(router.navigate).not.toHaveBeenCalled();
  notifications().__emitResponse(tapOn(pushNotification(EVENTS[3], customer('109'))));
  notifications().__emitResponse(tapOn(pushNotification(EVENTS[1], guest('128'))));
  notifications().__emitResponse(tapOn(pushNotification('Hello', { url: '/somewhere' })));
  expect(router.navigate.mock.calls).toEqual([['/orders/109'], ['/order-confirmation/128'], ['/']]);
});

test('in the foreground a push shows as a banner, without a badge, and its order is fetched again', async () => {
  showPushesInForeground();
  const handler = notifications().setNotificationHandler.mock.calls[0][0] as { handleNotification: () => Promise<unknown> };
  await expect(handler.handleNotification()).resolves.toEqual({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false });

  const client = await renderObserver();
  client.setQueryData(['my-order', '117'], { id: '117' });
  client.setQueryData(['order', '117', false], { id: '117' });
  client.setQueryData(['orders'], { pages: [] });
  client.setQueryData(['my-order', '5'], { id: '5' });
  notifications().__emitReceived(pushNotification(EVENTS[4], customer('117')));
  expect(client.getQueryState(['my-order', '117'])?.isInvalidated).toBe(true);
  expect(client.getQueryState(['order', '117', false])?.isInvalidated).toBe(true);
  expect(client.getQueryState(['orders'])?.isInvalidated).toBe(true);
  expect(client.getQueryState(['my-order', '5'])?.isInvalidated).toBe(false);
  expect(router.navigate).not.toHaveBeenCalled();
  refreshOrder(client, { url: '/' }); // no order named: nothing
});
