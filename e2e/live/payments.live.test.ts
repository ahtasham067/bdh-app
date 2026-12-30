// Online payment, live against the test stack and its PayFast mock, with the app's own functions: an
// order placed unpaid, the link to PayFast's page, and what the server then says, for every way a payment
// can go (docs/plans/payfast.md). The shop's admin sees the same. Never the real PayFast.
import { fetchCustomerOrder, fetchGuestOrder, fetchQuote, type OrderBody } from '@/api/checkout';
import { fetchProductById, fetchSettings } from '@/api/catalog';
import { cancelPayment, fetchPayment, postPaymentStart, type Payer } from '@/api/payments';
import { fetchOrders } from '@/api/orders';
import { logout, register } from '@/auth/account';
import { addToCart, clearCart, orderItem, readCart } from '@/cart/cart';
import { newAttempt, newKey, sendAttempt } from '@/checkout/placeOrder';
import { redirectSystemPath } from '@/navigation/incomingLink';
import { payPageUrl } from '@/payments/payPage';
import { giveCartBack, pendingPayments, rememberPayment } from '@/payments/pending';
import { startPayment } from '@/payments/start';
import { paymentView } from '@/payments/state';
import { fetchAppConfig } from '@/update/appConfig';

import { adminOrder, atPayFast, CITIES, FLAT_CHARGE, freshEmail, freshPhone, freshStack, loseNotices, settlePayment, timeIsUp } from './stack';

const city = CITIES[0].name;

beforeAll(freshStack, 120_000);
afterEach(async () => {
  clearCart();
  await loseNotices(false);
});

type Online = Exclude<OrderBody['paymentMethod'], 'cod'>;

/** Two Blue Ball Pens to pay online, placed as checkout places them. */
async function placed(method: Online, { guest = true, pickup = false } = {}): Promise<Payer> {
  const pen = await fetchProductById(1);
  addToCart({ id: pen.id, name: pen.name, price: Number(pen.discountedPrice ?? pen.price) }, 2);
  const lines = readCart();
  const where = pickup ? ({ deliveryType: 'pickup' } as const) : ({ deliveryType: 'delivery', city } as const);
  const quote = await fetchQuote(lines, where);
  const body: OrderBody = {
    ...(guest && { guest: true as const }),
    items: lines.map(orderItem),
    shippingAddress: { name: 'Live Payer', phone: freshPhone(), ...(!pickup && { address: 'House 7, Canal Road, near the park', city }) },
    paymentMethod: method,
    deliveryType: where.deliveryType,
    subtotal: quote.subtotal,
    deliveryCharges: quote.deliveryCharges,
    total: quote.total,
  };
  const result = await sendAttempt(newAttempt(body, !guest));
  if (result.kind !== 'placed') throw new Error(`Not placed: ${JSON.stringify(result)}`);
  rememberPayment({ orderId: result.orderId, guest, lines });
  clearCart();
  return { orderId: result.orderId, guestToken: result.guestToken ?? null };
}

const view = async (payer: Payer) => paymentView(await fetchPayment(payer));
const lastReference = async (payer: Payer) => (await adminOrder(payer.orderId)).payment.attempts[0].reference;

test('the stack offers online payment, in test mode', async () => {
  expect((await fetchAppConfig()).flags?.onlinePayments).toBe(true);
  expect((await fetchSettings()).onlinePayments).toMatchObject({
    enabled: true,
    mode: 'sandbox',
    methods: ['payfast_card', 'payfast_easypaisa', 'payfast_jazzcash'],
    timeoutMinutes: 30,
  });
});

test('a guest’s delivery, paid: the app’s link back, and the order approved for the customer and the admin', async () => {
  const payer = await placed('payfast_easypaisa');
  expect(await fetchPayment(payer)).toMatchObject({ paymentStatus: 'pending_payment', total: 100 + FLAT_CHARGE, canRetry: true, lastAttempt: null });
  expect(await adminOrder(payer.orderId)).toMatchObject({ status: 'pending', payment: { status: 'pending_payment' } });
  const link = await startPayment(payer);
  expect(payPageUrl(link)).toMatch(/^https:\/\/www\.example\.com\/payment\/open\?s=/);
  const back = await atPayFast(link, 'paid');
  expect(back).toBe(`bdh://payment/${payer.orderId}`);
  expect(await redirectSystemPath({ path: back!, initial: false })).toBe(`/payment/${payer.orderId}`);
  expect(await view(payer)).toBe('paid');
  expect(await fetchGuestOrder(payer.orderId, payer.guestToken!)).toMatchObject({ status: 'approved', paymentStatus: 'paid' });
  const seen = await adminOrder(payer.orderId);
  expect(seen).toMatchObject({ status: 'approved', payment: { status: 'paid', attempts: [{ status: 'paid' }] } });
  expect(seen.payment.attempts[0].reference).toMatch(new RegExp(`^BDH-${payer.orderId}-[0-9A-F]{10}$`));
  // Paid once: no second payment.
  await expect(startPayment(payer)).rejects.toMatchObject({ status: 409, code: 'already_paid' });
});

test('a customer’s pickup order, paid by card; nobody else can see or pay it', async () => {
  const customer = { name: 'Live Payer', email: freshEmail('payer'), phone: freshPhone(), address: '7 Canal Road', password: 'payer-pass-123' };
  await register(customer);
  const payer = await placed('payfast_card', { guest: false, pickup: true });
  expect(payer.guestToken).toBeNull();
  await atPayFast(await startPayment(payer), 'paid');
  expect(await view(payer)).toBe('paid');
  expect((await fetchOrders(1)).orders[0]).toMatchObject({ id: payer.orderId, status: 'approved', paymentStatus: 'paid', paymentMethod: 'payfast_card' });
  await logout();
  await register({ ...customer, email: freshEmail('other'), phone: freshPhone() });
  await expect(fetchPayment(payer)).rejects.toMatchObject({ status: 404 });
  await expect(postPaymentStart(payer, newKey())).rejects.toMatchObject({ status: 404 });
  await expect(fetchCustomerOrder(payer.orderId)).rejects.toMatchObject({ status: expect.any(Number) });
  await logout();
});

test('declined, then paid at the second try (the admin lists the newest first)', async () => {
  const payer = await placed('payfast_jazzcash');
  await atPayFast(await startPayment(payer), 'declined');
  expect(await view(payer)).toBe('notCompleted');
  await atPayFast(await startPayment(payer), 'paid');
  expect(await view(payer)).toBe('paid');
  expect((await adminOrder(payer.orderId)).payment.attempts.map((attempt) => attempt.status)).toEqual(['paid', 'failed']);
});

test('the same tap sent twice is one attempt', async () => {
  const payer = await placed('payfast_card');
  const key = newKey();
  const [first, second] = [await postPaymentStart(payer, key), await postPaymentStart(payer, key)];
  expect(second).toEqual(first);
  expect((await adminOrder(payer.orderId)).payment.attempts).toHaveLength(1);
});

test('cancelled at PayFast, then the order given up: cancelled, and its cart is back', async () => {
  const payer = await placed('payfast_easypaisa');
  await atPayFast(await startPayment(payer), 'cancelled');
  expect(await view(payer)).toBe('notCompleted');
  expect(paymentView(await cancelPayment(payer))).toBe('cancelled');
  giveCartBack(payer.orderId);
  expect(readCart().map((line) => [line.id, line.quantity])).toEqual([[1, 2]]);
  expect(await adminOrder(payer.orderId)).toMatchObject({ status: 'cancelled', payment: { status: 'cancelled' } });
  await expect(startPayment(payer)).rejects.toMatchObject({ status: 409, code: 'not_payable' });
});

test('the app killed while paying: opened again, the remembered order is found paid', async () => {
  const payer = await placed('payfast_easypaisa');
  await loseNotices(true);
  // Paid on PayFast's page, the browser and the app closed: no notice, no return.
  await atPayFast(await startPayment(payer), 'paid', { closed: true });
  expect(await adminOrder(payer.orderId)).toMatchObject({ payment: { status: 'pending_payment' } });
  expect(pendingPayments()[0].orderId).toBe(payer.orderId);
  expect(await view(payer)).toBe('paid');
  expect(await adminOrder(payer.orderId)).toMatchObject({ status: 'approved', payment: { status: 'paid' } });
});

test('PayFast’s page closed without paying: not completed, may be tried again', async () => {
  const payer = await placed('payfast_card');
  await atPayFast(await startPayment(payer), null);
  expect(await fetchPayment(payer)).toMatchObject({ outcome: 'unpaid', canRetry: true });
  expect(await view(payer)).toBe('notCompleted');
});

test('the bank hasn’t finished: processing, then paid', async () => {
  const payer = await placed('payfast_easypaisa');
  await atPayFast(await startPayment(payer), 'pending');
  expect(await view(payer)).toBe('processing');
  await settlePayment(await lastReference(payer));
  expect(await view(payer)).toBe('paid');
});

test('the time runs out: expired without an attempt, failed after a declined one, both cancelled', async () => {
  const left = await placed('payfast_card');
  await timeIsUp(left.orderId);
  expect(await view(left)).toBe('expired');
  expect(await adminOrder(left.orderId)).toMatchObject({ status: 'cancelled', payment: { status: 'expired' } });
  const declined = await placed('payfast_card');
  await atPayFast(await startPayment(declined), 'declined');
  await timeIsUp(declined.orderId);
  expect(await view(declined)).toBe('failed');
  expect(await adminOrder(declined.orderId)).toMatchObject({ status: 'cancelled', payment: { status: 'failed' } });
});
