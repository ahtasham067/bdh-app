import { fetchQuote, quoteRequest, type OrderBody } from '@/api/checkout';
import { errorList, userMessage } from '@/api/errors';
import type { CartLine } from '@/cart/cart';
import { newAttempt, RETRY_DELAYS_MS, sendAttempt } from '@/checkout/placeOrder';
import { networkDown, reply, serveApi, servedRequests } from '@/test/render';

const notebook: CartLine = { id: 7, product_id: 7, name: 'Red Notebook', price: '120.0', quantity: 2 };
const pencil: CartLine = {
  id: 9,
  product_id: 9,
  name: 'Pencil',
  price: '230',
  image: 'https://res.cloudinary.com/x/p.png',
  quantity: 1,
  purchase: 'pack',
  packSize: 10,
  color: 'Blue',
  sizeId: 3,
  sizeName: 'HB',
};

const body: OrderBody = {
  guest: true,
  items: [notebook].map((line) => quoteRequest([line]).items[0]),
  shippingAddress: { name: 'Sara Ahmed', email: '', phone: '03001234567', address: 'House 12, Street 4, Farid Town, Sahiwal' },
  paymentMethod: 'cod',
  deliveryType: 'delivery',
  subtotal: 240,
  deliveryCharges: 150,
  total: 390,
};

const noWait = jest.fn(async (_ms: number) => {});
beforeEach(() => noWait.mockClear());

test('the quote request: the lines as the website sends them, the city only for a delivery', () => {
  expect(quoteRequest([notebook, pencil], { deliveryType: 'delivery', city: 'Lahore' })).toEqual({
    items: [
      { id: 7, product_id: 7, name: 'Red Notebook', price: '120.0', image: undefined, quantity: 2 },
      {
        id: 9,
        product_id: 9,
        name: 'Pencil (HB, Pack of 10, Blue)',
        price: '230',
        image: 'https://res.cloudinary.com/x/p.png',
        quantity: 1,
        sizeId: 3,
        color: 'Blue',
        purchase: 'pack',
        packSize: 10,
      },
    ],
    deliveryType: 'delivery',
    city: 'Lahore',
  });
  // A pickup sends no city; no city yet sends none either.
  expect(quoteRequest([notebook], { deliveryType: 'pickup', city: 'Lahore' })).toEqual({ items: expect.any(Array), deliveryType: 'pickup' });
  expect(quoteRequest([notebook], { deliveryType: 'delivery', city: null })).toEqual({ items: expect.any(Array), deliveryType: 'delivery' });
});

test('a quote is read with safe defaults, the server numbers as they come', async () => {
  serveApi({
    'POST /api/cart/quote': {
      ok: false,
      lines: [{ productId: 7, title: 'Red Notebook', unitPrice: 120, quantity: 5, available: 3, problems: ['Only 3 pieces of "Red Notebook" are available.'] }],
      subtotal: 600,
      deliveryCharges: 0,
      roundingAdjustment: -0.5,
      total: 599.5,
      delivery: { status: 'needs_city', message: 'Please choose your city from the list, so we can work out the delivery charge.' },
      minimumOrderAmount: 1000,
    },
  });
  const quote = await fetchQuote([notebook]);
  expect(quote).toMatchObject({ ok: false, subtotal: 600, deliveryCharges: 0, roundingAdjustment: -0.5, total: 599.5, minimumOrderAmount: 1000 });
  expect(quote.delivery).toEqual({
    status: 'needs_city',
    city: null,
    free: false,
    message: 'Please choose your city from the list, so we can work out the delivery charge.',
  });
  expect(quote.deliveryType).toBe('delivery');
  expect(quote.lines[0]).toMatchObject({ available: 3, priceChanged: false, problems: ['Only 3 pieces of "Red Notebook" are available.'] });
  expect(servedRequests()[0].body).toEqual(quoteRequest([notebook]));
});

test('Place order: one key, the same body on every retry of a lost answer, then the order', async () => {
  let tries = 0;
  serveApi({
    'POST /api/orders': () => {
      tries += 1;
      if (tries < 3) networkDown();
      return reply(201, { orderId: '128', guestToken: 'g'.repeat(43) });
    },
  });
  const attempt = newAttempt(body, false);
  expect(attempt.key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(await sendAttempt(attempt, noWait)).toEqual({ kind: 'placed', orderId: '128', guestToken: 'g'.repeat(43) });
  const requests = servedRequests();
  expect(requests).toHaveLength(3);
  expect(new Set(requests.map((request) => request.headers.get('Idempotency-Key')))).toEqual(new Set([attempt.key]));
  expect(requests.every((request) => JSON.stringify(request.body) === JSON.stringify(body))).toBe(true);
  expect(requests[0].headers.get('Authorization')).toBeNull();
  expect(noWait.mock.calls).toEqual([[1_000], [3_000]]);
});

test('still no answer after 3 retries: the result is unknown, the attempt kept', async () => {
  serveApi({ 'POST /api/orders': networkDown });
  expect(await sendAttempt(newAttempt(body, false), noWait)).toEqual({ kind: 'unknown' });
  expect(servedRequests()).toHaveLength(4);
  expect(noWait.mock.calls.map(([ms]) => ms)).toEqual([...RETRY_DELAYS_MS]);
});

test('the key still being worked on (409) is unknown too; a refusal and a server error are told apart', async () => {
  serveApi({ 'POST /api/orders': reply(409, { message: 'Your order is still being placed.', code: 'idempotency_in_progress' }) });
  expect(await sendAttempt(newAttempt(body, false), noWait)).toEqual({ kind: 'unknown' });

  serveApi({
    'POST /api/orders': reply(422, {
      message: 'Refused',
      errors: ['Only 3 pieces of "Red Notebook" are available.', 'This size of "Pencil" is no longer available.'],
    }),
  });
  const refused = await sendAttempt(newAttempt(body, false), noWait);
  expect(refused.kind).toBe('refused');
  if (refused.kind === 'refused') expect(errorList(refused.error)).toHaveLength(2);

  serveApi({ 'POST /api/orders': reply(500, { message: 'Internal Server Error' }) });
  const failed = await sendAttempt(newAttempt(body, false), noWait);
  expect(failed.kind).toBe('failed');
  if (failed.kind === 'failed') {
    expect(userMessage(failed.error, { action: 'place your order' })).toBe(
      'Something went wrong on our end while trying to place your order. Please try again in a moment.',
    );
  }
  expect(noWait).not.toHaveBeenCalled();
});
