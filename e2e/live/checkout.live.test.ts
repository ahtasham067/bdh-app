// The cart, checkout, My orders and tracking, live against the test stack with the app's own functions:
// the app's cart module, the quote, an order placed with its Idempotency-Key and sent again, a guest's
// order and its link, refusals, and the tracking page's lookup (docs/plans/live-api-e2e.md).
import { fetchOrdering, fetchProductById } from '@/api/catalog';
import { fetchCustomerOrder, fetchGuestOrder, fetchQuote, type OrderBody, type ShippingAddress } from '@/api/checkout';
import { serverMessage } from '@/api/errors';
import { apiBaseUrl, appHeaders } from '@/api/http';
import { fetchOrders } from '@/api/orders';
import { login, logout, register } from '@/auth/account';
import { getGuestToken, saveGuestToken } from '@/auth/session';
import { addToCart, clearCart, orderItem, readCart, removeLine, setLineQuantity, type CartItem } from '@/cart/cart';
import { newAttempt, sendAttempt } from '@/checkout/placeOrder';
import { trackHref } from '@/lib/tracking-stages';

import { CITIES, eventually, FLAT_CHARGE, freshEmail, freshPhone, freshStack, settle, whatsappMessages } from './stack';

// Seed products (the website's scripts/parity seed): plenty in stock, no sizes, well under the
// free-delivery amount together.
const PEN = 1; // Blue Ball Pen, 50
const BOX = 3; // Geometry Box, 100
const NOTEBOOK = 2; // Red Notebook, 5 in stock

const city = CITIES[0].name;
const customer = { name: 'Live Buyer', email: freshEmail('buyer'), phone: freshPhone(), address: '7 Canal Road', password: 'buyer-pass-123' };

async function cartItem(id: number): Promise<CartItem> {
  const product = await fetchProductById(id);
  return {
    id: product.id,
    name: product.name,
    price: Number(product.discountedPrice ?? product.price),
    originalPrice: Number(product.price),
    image: product.image ?? undefined,
  };
}

async function orderBody(shippingAddress: ShippingAddress, guest = false): Promise<OrderBody> {
  const quote = await fetchQuote(readCart(), { deliveryType: 'delivery', city });
  return {
    ...(guest && { guest: true as const }),
    items: readCart().map(orderItem),
    shippingAddress,
    paymentMethod: 'cod',
    deliveryType: 'delivery',
    subtotal: quote.subtotal,
    deliveryCharges: quote.deliveryCharges,
    total: quote.total,
  };
}

/** The website's tracking page's lookup (the app opens that page: trackHref). */
const track = (body: unknown) =>
  fetch(`${apiBaseUrl()}/api/track`, { method: 'POST', headers: { ...appHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

let pen: CartItem;
let box: CartItem;
let orderId = '';

beforeAll(async () => {
  await freshStack();
  const ordering = await fetchOrdering();
  if (!ordering.open) throw new Error(`The test stack's store is closed now (${JSON.stringify(ordering)}): orders would be refused.`);
  [pen, box] = await Promise.all([cartItem(PEN), cartItem(BOX)]);
}, 120_000);

afterEach(() => clearCart());

test('the cart: add, change, remove; the quote prices it for delivery and for pickup', async () => {
  addToCart(pen, 1);
  addToCart(pen, 1);
  addToCart(box, 3);
  setLineQuantity(box, 1);
  addToCart(await cartItem(NOTEBOOK), 1);
  removeLine(await cartItem(NOTEBOOK));
  expect(readCart().map((line) => [line.id, line.quantity])).toEqual([
    [PEN, 2],
    [BOX, 1],
  ]);

  const delivery = await fetchQuote(readCart(), { deliveryType: 'delivery', city });
  expect(delivery).toMatchObject({
    ok: true,
    subtotal: 200,
    deliveryCharges: FLAT_CHARGE,
    total: 200 + FLAT_CHARGE,
    delivery: { status: 'priced', city, free: false },
  });
  expect(await fetchQuote(readCart(), { deliveryType: 'delivery' })).toMatchObject({ deliveryCharges: null, total: null, delivery: { status: 'needs_city' } });
  expect(await fetchQuote(readCart(), { deliveryType: 'delivery', city: 'Nowhere Town' })).toMatchObject({ delivery: { status: 'unknown_city' } });
  expect(await fetchQuote(readCart(), { deliveryType: 'pickup' })).toMatchObject({ ok: true, deliveryCharges: 0, total: 200, delivery: { status: 'pickup' } });
});

test('the quote flags a changed price and more than the stock', async () => {
  addToCart({ ...pen, price: 1 }, 1);
  addToCart(await cartItem(NOTEBOOK), 6);
  const quote = await fetchQuote(readCart(), { deliveryType: 'pickup' });
  expect(quote.ok).toBe(false);
  expect(quote.lines.find((line) => line.productId === PEN)).toMatchObject({ priceChanged: true, unitPrice: 50 });
  expect(quote.lines.find((line) => line.productId === NOTEBOOK)).toMatchObject({ available: 5, problems: [expect.any(String)] });
});

test('a customer’s order is placed once, even when the same attempt is sent again', async () => {
  await register(customer);
  addToCart(pen, 2);
  addToCart(box, 1);
  const attempt = newAttempt(await orderBody({ name: customer.name, email: customer.email, phone: customer.phone, address: customer.address, city }), true);

  const placed = await sendAttempt(attempt);
  expect(placed).toMatchObject({ kind: 'placed', orderId: expect.stringMatching(/^\d+$/) });
  orderId = placed.kind === 'placed' ? placed.orderId : '';
  expect(await sendAttempt(attempt)).toEqual(placed);

  const page = await fetchOrders(1);
  expect(page.orders.map((order) => order.id)).toEqual([orderId]);
  await eventually(whatsappMessages, (messages) => messages.length >= 1);
  await settle();
  expect(await whatsappMessages()).toHaveLength(1);
});

test('My orders: the order’s details, priced by the server', async () => {
  const order = await fetchCustomerOrder(orderId);
  expect(order).toMatchObject({ id: orderId, paymentMethod: 'cod', deliveryType: 'delivery', subtotal: 200, deliveryCharges: FLAT_CHARGE, shipment: null });
  expect(order.items.map((item) => [item.id, item.quantity])).toEqual(
    expect.arrayContaining([
      [PEN, 2],
      [BOX, 1],
    ]),
  );
  expect(order.shippingAddress).toMatchObject({ name: customer.name, phone: customer.phone, city });
});

test('another customer can’t open the order', async () => {
  await logout();
  await register({ ...customer, email: freshEmail('other'), phone: freshPhone() });
  await expect(fetchCustomerOrder(orderId)).rejects.toMatchObject({ status: 404 });
  await logout();
});

test('a guest’s order: its link’s token opens it; another token doesn’t', async () => {
  const phone = freshPhone();
  addToCart(box, 2);
  const placed = await sendAttempt(
    newAttempt(await orderBody({ name: 'Live Guest', email: freshEmail('guest'), phone, address: '3 Jail Road', city }, true), false),
  );
  expect(placed).toMatchObject({ kind: 'placed', orderId: expect.stringMatching(/^\d+$/), guestToken: expect.any(String) });
  if (placed.kind !== 'placed') return;
  await saveGuestToken(placed.orderId, placed.guestToken!);

  const order = await fetchGuestOrder(placed.orderId, (await getGuestToken(placed.orderId))!);
  expect(order).toMatchObject({ id: placed.orderId, subtotal: 200, deliveryCharges: FLAT_CHARGE });
  await expect(fetchGuestOrder(placed.orderId, 'not-the-token')).rejects.toMatchObject({ status: 404 });
});

test('a delivery charge that is no longer right is refused with the website’s words', async () => {
  await login(customer.email, customer.password);
  addToCart(pen, 1);
  const body = { ...(await orderBody({ name: customer.name, phone: customer.phone, address: customer.address, city })) };
  const stale = { ...body, deliveryCharges: FLAT_CHARGE + 100, total: (body.total ?? 0) + 100 };
  const refused = await sendAttempt(newAttempt(stale, true));
  expect(refused).toMatchObject({ kind: 'refused', error: { status: 422 } });
  if (refused.kind !== 'refused') return;
  // The website's changedChargeMessage (lib/server/backend/delivery.ts); a schedule refusal would carry a code.
  expect(serverMessage(refused.error)).toMatch(new RegExp(`delivery charge to ${city} is now .*${FLAT_CHARGE}`));
  expect(refused.error.code).toBeUndefined();
  expect((await fetchOrders(1)).orders).toHaveLength(1);
  await logout();
});

test('tracking: the order and its phone find it, not booked yet; another phone doesn’t', async () => {
  expect(trackHref()).toMatch(/\/track$/);
  const found = await track({ orderId, phone: customer.phone });
  expect(found.status).toBe(200);
  expect(await found.json()).toMatchObject({ booked: false, message: expect.any(String) });
  expect((await track({ orderId, phone: freshPhone() })).status).toBe(404);
  expect((await track({ orderId })).status).toBe(422);
});
