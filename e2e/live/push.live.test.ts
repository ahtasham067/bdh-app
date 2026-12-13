// Order updates on this phone, live against the test stack with the app's own push code: a guest's phone
// follows its orders, a login moves the phone to the customer, logging out unsubscribes it
// (docs/plans/live-api-e2e.md). The permission is granted in the notifications mock and the token is the
// stand-in the stack's Expo mock accepts (e2e/live/env.ts); nothing reaches Expo.
import * as Notifications from 'expo-notifications';

import { fetchQuote } from '@/api/checkout';
import { fetchProductById } from '@/api/catalog';
import { login, logout, register } from '@/auth/account';
import { saveGuestToken } from '@/auth/session';
import { addToCart, clearCart, orderItem, readCart } from '@/cart/cart';
import { newAttempt, sendAttempt } from '@/checkout/placeOrder';
import { startPush, syncPush, __resetPushForTests } from '@/push/register';
import type { NotificationsMock } from '@/test/push';

import { CITIES, eventually, freshEmail, freshPhone, freshStack, pushDevices } from './stack';

const TOKEN = 'ExponentPushToken[bdh-live-phone]';
const city = CITIES[0].name;
const customer = { name: 'Live Follower', email: freshEmail('push'), phone: freshPhone(), address: '9 Ferozepur Road', password: 'push-pass-123' };
const mock = (Notifications as unknown as NotificationsMock).__state;

const thisPhone = async () => (await pushDevices()).find((device) => device.token === TOKEN);

beforeAll(async () => {
  await freshStack();
  mock.permission = { status: 'granted', granted: true, canAskAgain: true, expires: 'never' };
}, 120_000);

afterAll(() => __resetPushForTests());

test('a guest’s phone is registered and follows the guest’s order', async () => {
  const product = await fetchProductById(1);
  addToCart({ id: product.id, name: product.name, price: Number(product.discountedPrice ?? product.price) }, 1);
  const quote = await fetchQuote(readCart(), { deliveryType: 'delivery', city });
  const placed = await sendAttempt(
    newAttempt(
      {
        guest: true,
        items: readCart().map(orderItem),
        shippingAddress: { name: 'Live Guest', phone: freshPhone(), address: '1 Mall Road', city },
        paymentMethod: 'cod',
        deliveryType: 'delivery',
        subtotal: quote.subtotal,
        deliveryCharges: quote.deliveryCharges,
        total: quote.total,
      },
      false,
    ),
  );
  clearCart();
  expect(placed).toMatchObject({ kind: 'placed', guestToken: expect.any(String) });
  if (placed.kind !== 'placed') return;
  await saveGuestToken(placed.orderId, placed.guestToken!);

  expect(await syncPush('guest-order')).toBe('registered');
  expect(await thisPhone()).toMatchObject({ platform: 'ios', userId: null, orders: [Number(placed.orderId)] });
});

test('after a login the phone is the customer’s; logging out unsubscribes it', async () => {
  await startPush();
  const { id } = await register(customer);
  const registered = await eventually(thisPhone, (device) => device?.userId === id);
  expect(registered).toMatchObject({ userId: id });

  await logout();
  expect(await thisPhone()).toBeUndefined();

  await login(customer.email, customer.password);
  expect(await eventually(thisPhone, (device) => device?.userId === id)).toMatchObject({ userId: id });
  await logout();
});
