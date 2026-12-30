import { onlineManager } from '@tanstack/react-query';
import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';

import * as SecureStore from 'expo-secure-store';

import { clearSession, getGuestToken, loadSession, saveSession, __resetSessionForTests } from '@/auth/session';
import { addToCart, clearCart, readCart, type CartItem } from '@/cart/cart';
import { GUEST_DETAILS_KEY } from '@/checkout/guestDetails';
import { UNCONFIRMED_MESSAGE } from '@/checkout/placeOrder';
import { matchCities } from '@/components/checkout/CityPicker';
import { CheckoutScreen } from '@/components/checkout/CheckoutScreen';
import { PENDING_KEY, pendingPayments } from '@/payments/pending';
import { startRequested, __resetStartsForTests } from '@/payments/start';
import { appStore } from '@/storage/kv';
import { requestErrors } from '@/test/contract';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';
import { networkDown, renderWithProviders, reply, serveApi, servedRequests, type Served } from '@/test/render';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
const { router } = jest.requireMock('expo-router') as { router: { replace: jest.Mock; navigate: jest.Mock } };
jest.mock('@/navigation/links', () => ({ ...jest.requireActual('@/navigation/links'), openSitePage: jest.fn(async () => {}) }));
const { openSitePage } = jest.requireMock('@/navigation/links') as { openSitePage: jest.Mock };

// Retries of a lost answer wait 1, 3 and 9 s: not in tests.
jest.mock('@/checkout/placeOrder', () => {
  const actual = jest.requireActual('@/checkout/placeOrder');
  return { ...actual, sendAttempt: (attempt: unknown) => actual.sendAttempt(attempt, async () => {}) };
});

const notebook: CartItem = { id: 7, product_id: 7, name: 'Red Notebook', price: '120' };
const CITIES = { cities: [{ name: 'Karachi' }, { name: 'Lahore' }, { name: 'Okara' }, { name: 'Sahiwal' }] };
const PICKUP = {
  name: 'Outlet 1',
  area: 'Urdu Bazar',
  address: 'Bharawan Di Hatti, Urdu Bazar, Sahiwal, Punjab, Pakistan',
  mapsUrl: 'https://www.google.com/maps?q=30.66,73.10',
  note: 'We will call you when your order is ready to collect. Please bring your order number.',
};
const settings = { freeDeliveryThreshold: 4000, minimumOrderAmount: 0, pickup: PICKUP, whatsappConfirmation: true };
const open = { open: true, message: null, today: '2026-12-02', todayLabel: 'Wed 2 Dec', options: [] };

const line = {
  productId: 7,
  title: 'Red Notebook',
  name: 'Red Notebook',
  unitPrice: 120,
  originalPrice: 120,
  quantity: 5,
  available: null,
  problems: [],
  priceChanged: false,
};
/** The server's quote for what was asked: pickup free, a city priced, no city not yet. */
function quoteFor(body: { deliveryType?: string; city?: string }) {
  const base = { ok: true, lines: [line], subtotal: 600, freeDeliveryThreshold: 4000, minimumOrderAmount: 0 };
  if (body.deliveryType === 'pickup')
    return {
      ...base,
      deliveryType: 'pickup',
      deliveryCharges: 0,
      roundingAdjustment: 0,
      total: 600,
      delivery: { status: 'pickup', city: null, free: false, message: null },
    };
  if (body.city)
    return {
      ...base,
      deliveryType: 'delivery',
      deliveryCharges: 240.12,
      roundingAdjustment: -0.12,
      total: 840,
      delivery: { status: 'priced', city: body.city, free: false, message: null },
    };
  return {
    ...base,
    deliveryType: 'delivery',
    deliveryCharges: null,
    roundingAdjustment: null,
    total: null,
    delivery: { status: 'needs_city', city: null, free: false, message: 'Please choose your city from the list, so we can work out the delivery charge.' },
  };
}
const quote = (_url: URL, request: Served) => quoteFor(request.body as { deliveryType?: string; city?: string });

const orderRequests = () => servedRequests().filter((entry) => entry.method === 'POST' && entry.url.pathname === '/api/orders');
const lastQuote = (): Served =>
  servedRequests()
    .filter((entry) => entry.url.pathname === '/api/cart/quote')
    .at(-1)!;

beforeEach(() => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  appStore.remove('cart');
  router.replace.mockReset();
  router.navigate.mockReset();
  __resetSessionForTests();
  addToCart(notebook, 5);
});
afterEach(() => act(async () => onlineManager.setOnline(true)));

const stack = (extra: Record<string, unknown> = {}) =>
  serveApi({ '/api/settings': settings, '/api/ordering': open, '/api/cities': CITIES, 'POST /api/cart/quote': quote, ...extra });

async function fillDetails(phone = '+92 300 1234567') {
  await userEvent.type(screen.getByLabelText('Full name, required'), 'Sara Ahmed');
  await userEvent.type(screen.getByLabelText('Phone number, required'), phone);
}

async function chooseCity(name: string) {
  await userEvent.press(screen.getByRole('button', { name: /^City, required/ }));
  await userEvent.type(screen.getByLabelText('Search cities'), name.slice(0, 3));
  await userEvent.press(screen.getByRole('radio', { name }));
}

test('the city list: names starting with what is typed first, dots and spaces aside', () => {
  expect(matchCities(['Dera Ghazi Khan', 'D.G. Khan', 'Lahore', 'Khanewal'], 'khan')).toEqual(['Khanewal', 'Dera Ghazi Khan', 'D.G. Khan']);
  expect(matchCities(['D.G. Khan', 'Lahore'], 'dg')).toEqual(['D.G. Khan']);
  expect(matchCities(['Lahore'], '')).toEqual(['Lahore']);
});

test('a guest’s details and the delivery’s city and address are checked on their fields', async () => {
  stack();
  await renderWithProviders(<CheckoutScreen />);
  expect(screen.getByText('No account needed.', { exact: false })).toBeOnTheScreen();
  expect(await screen.findByLabelText('Delivery charges, Choose your city')).toBeOnTheScreen();
  await userEvent.type(screen.getByLabelText('Full name, required'), 'S');
  await userEvent.type(screen.getByLabelText('Email (optional)'), 'sara@');
  await userEvent.type(screen.getByLabelText('Phone number, required'), '0300 12345');
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  expect(screen.getByText('Please enter your full name.')).toBeOnTheScreen();
  expect(screen.getByText('Please enter a valid email address, or leave it empty.')).toBeOnTheScreen();
  expect(screen.getByText('Please enter a valid Pakistani mobile number, like 0300 1234567.')).toBeOnTheScreen();
  expect(screen.getByText('Please choose your city from the list.')).toBeOnTheScreen();
  expect(screen.getByText('Please enter your full address: house number, street, area and a nearby landmark.')).toBeOnTheScreen();
  expect(orderRequests()).toHaveLength(0);
});

test('a guest’s delivery: the city priced by the server, one Idempotency-Key, then the confirmation', async () => {
  stack({ 'POST /api/orders': reply(201, { orderId: '128', guestToken: 'g'.repeat(43) }) });
  await renderWithProviders(<CheckoutScreen />);
  await screen.findByLabelText('Delivery charges, Choose your city');
  expect(screen.getByText('To your address anywhere in Pakistan, by courier. Delivery will be available within 7 days.')).toBeOnTheScreen();
  await fillDetails();
  await chooseCity('Lahore');
  expect(await screen.findByLabelText('Delivery charges, ₨240.12')).toBeOnTheScreen();
  expect(screen.getByLabelText('Rounding adjustment, −₨0.12')).toBeOnTheScreen();
  expect(screen.getAllByLabelText('Total, ₨840').length).toBeGreaterThan(0);
  expect(screen.getByText('Add ₨3,400 more for free delivery.')).toBeOnTheScreen();
  expect(lastQuote().body).toMatchObject({ deliveryType: 'delivery', city: 'Lahore' });
  await userEvent.type(screen.getByLabelText('Address, required'), 'House 12, Street 4, Model Town');
  await userEvent.type(screen.getByLabelText('Order Instructions (Optional)'), 'Call before coming');
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/order-confirmation/128'));
  const [order] = orderRequests();
  expect(order.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
  expect(order.headers.get('Authorization')).toBeNull();
  expect(order.body).toEqual({
    guest: true,
    items: [{ id: 7, product_id: 7, name: 'Red Notebook', price: '120', quantity: 5 }],
    shippingAddress: { name: 'Sara Ahmed', email: '', phone: '03001234567', address: 'House 12, Street 4, Model Town', city: 'Lahore' },
    paymentMethod: 'cod',
    deliveryType: 'delivery',
    instructions: 'Call before coming',
    subtotal: 600,
    deliveryCharges: 240.12,
    total: 840,
  });
  expect(readCart()).toEqual([]);
  expect(await getGuestToken('128')).toBe('g'.repeat(43));
});

test('pickup from the shop: free, the outlet and its hours, no address or city', async () => {
  stack({ 'POST /api/orders': reply(201, { orderId: '129', guestToken: 'p'.repeat(43) }) });
  await renderWithProviders(<CheckoutScreen />);
  await screen.findByLabelText('Delivery charges, Choose your city');
  await userEvent.press(screen.getByRole('radio', { name: 'Pickup from shop' }));
  expect(await screen.findByLabelText('Delivery charges, Pickup from shop, Free')).toBeOnTheScreen();
  expect(screen.getByText('Outlet 1, Urdu Bazar')).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: 'Open in Google Maps' })).toBeOnTheScreen();
  expect(screen.getByText(PICKUP.note)).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: 'Cash at pickup, Pay when you collect your order' })).toBeOnTheScreen();
  expect(screen.queryByLabelText('Address, required')).toBeNull();
  await waitFor(() => expect(lastQuote().body).toEqual({ items: expect.any(Array), deliveryType: 'pickup' }));
  await fillDetails();
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/order-confirmation/129'));
  expect(orderRequests()[0].body).toMatchObject({
    deliveryType: 'pickup',
    shippingAddress: { name: 'Sara Ahmed', email: '', phone: '03001234567' },
    deliveryCharges: 0,
    total: 600,
  });
  expect((orderRequests()[0].body as { shippingAddress: Record<string, unknown> }).shippingAddress).not.toHaveProperty('city');
});

test('no cities on the list: delivery is off and pickup is chosen', async () => {
  stack({ '/api/cities': { cities: [] } });
  await renderWithProviders(<CheckoutScreen />);
  expect(await screen.findByTestId('delivery-unavailable')).toHaveTextContent('Delivery is not available right now, please choose Pickup.');
  expect(screen.getByRole('radio', { name: 'Delivery' })).toBeDisabled();
  expect(await screen.findByTestId('pickup-details')).toBeOnTheScreen();
});

test('no answer after the retries: the order may exist, Try again sends the same tap again', async () => {
  let down = true;
  stack({ 'POST /api/orders': () => (down ? networkDown() : reply(201, { orderId: '130', guestToken: 'h'.repeat(43) })) });
  await renderWithProviders(<CheckoutScreen />);
  await screen.findByLabelText('Delivery charges, Choose your city');
  await userEvent.press(screen.getByRole('radio', { name: 'Pickup from shop' }));
  await fillDetails();
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  expect(await screen.findByText('We couldn’t confirm your order. Check My orders before trying again.')).toBeOnTheScreen();
  // The terms go with Place order, not with Try again.
  expect(screen.queryByTestId('order-agreement')).toBeNull();
  expect(orderRequests()).toHaveLength(4);
  expect(screen.queryByRole('button', { name: 'My orders' })).toBeNull();
  down = false;
  await userEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/order-confirmation/130'));
  const requests = orderRequests();
  expect(new Set(requests.map((request) => request.headers.get('Idempotency-Key'))).size).toBe(1);
  expect(new Set(requests.map((request) => JSON.stringify(request.body))).size).toBe(1);
});

test('refusals: a changed charge, several reasons, and the guest’s rate limit', async () => {
  const refusals = [
    reply(422, {
      message: 'The delivery charge to Lahore is now ₨250. Please check your order and place it again.',
      errors: ['The delivery charge to Lahore is now ₨250. Please check your order and place it again.'],
    }),
    reply(422, { message: 'Refused', errors: ['Only 3 pieces of “Red Notebook” are available.', 'Please choose your city from the list.'] }),
    reply(429, { message: 'Too Many Requests', error: 'Too Many Requests' }, { 'Retry-After': '600' }),
  ];
  stack({ 'POST /api/orders': () => refusals.shift() });
  await renderWithProviders(<CheckoutScreen />);
  await screen.findByLabelText('Delivery charges, Choose your city');
  await fillDetails();
  await chooseCity('Lahore');
  await userEvent.type(screen.getByLabelText('Address, required'), 'House 12, Street 4, Model Town');
  await screen.findByLabelText('Delivery charges, ₨240.12');
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  expect(await screen.findByText('The delivery charge to Lahore is now ₨250. Please check your order and place it again.')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  expect(await screen.findByText('Your order could not be placed:')).toBeOnTheScreen();
  expect(screen.getByText('• Only 3 pieces of “Red Notebook” are available.')).toBeOnTheScreen();
  // Under any list of item problems, as on the website.
  expect(screen.getByRole('link', { name: 'Review your cart' })).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  expect(
    await screen.findByText('Too many orders from this phone number or network. Please try again later, or call or WhatsApp us to order.'),
  ).toBeOnTheScreen();
  expect(new Set(orderRequests().map((request) => request.headers.get('Idempotency-Key'))).size).toBe(3);
});

test('a day off: the closure, and Place order waits', async () => {
  stack({
    '/api/ordering': {
      open: false,
      message: null,
      today: '2026-12-02',
      todayLabel: 'Wed 2 Dec',
      nextOpenDate: '2026-12-03',
      nextOpenLabel: 'tomorrow',
      options: [],
    },
  });
  await renderWithProviders(<CheckoutScreen />);
  expect(await screen.findByText('The shop is closed today')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Place order' })).toBeDisabled();
});

test('a customer: details and saved addresses fill in, a saved address without a city gets one after the order', async () => {
  await saveSession({ token: 'customer-token', expiresAt: Math.floor(Date.now() / 1000) + 3600 });
  const saved = [
    { id: 1, label: 'Home', address: 'House 1, Model Town', city: null },
    { id: 2, label: 'Office', address: 'Office 5, Main Road', city: 'Okara' },
    ...[3, 4, 5].map((id) => ({ id, label: `Place ${id}`, address: `House ${id}, Farid Town`, city: 'Sahiwal' })),
  ];
  stack({
    '/api/me': { user: { id: 9, name: 'Ali Raza', email: null, phone_number: '0300 1234567', address: 'House 1, Model Town' } },
    'GET /api/addresses': saved,
    'PATCH /api/addresses': reply(200, { id: 1, label: 'Home', address: 'House 1, Model Town', city: 'Lahore' }),
    'DELETE /api/addresses': reply(204, null),
    'POST /api/orders': reply(201, { orderId: '140' }),
  });
  const { client } = await renderWithProviders(<CheckoutScreen />);
  // My orders loaded a moment ago: still fresh, so without the order's refresh it would show without it.
  client.setQueryData(['orders'], { pages: [], pageParams: [1] });
  expect(await screen.findByDisplayValue('Ali Raza')).toBeOnTheScreen();
  expect(screen.queryByText('No account needed.', { exact: false })).toBeNull();
  expect(await screen.findByText('Your saved addresses')).toBeOnTheScreen();
  expect(screen.getByText('No city saved: choose it below')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('checkbox', { name: 'Save this address to my account' }));
  expect(screen.getByText('You can save at most 5 addresses. Remove one first.')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Remove saved address Place 5' }));
  await waitFor(() => expect(servedRequests().some((entry) => entry.method === 'DELETE' && entry.url.pathname === '/api/addresses/5')).toBe(true));
  await userEvent.press(screen.getByRole('radio', { name: 'Home, House 1, Model Town' }));
  expect(screen.getByText('This saved address has no city yet: choose it here and we will save it with your address.')).toBeOnTheScreen();
  await chooseCity('Lahore');
  await screen.findByLabelText('Delivery charges, ₨240.12');
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/order-confirmation/140'));
  expect(client.getQueryState(['orders'])?.isInvalidated).toBe(true);
  const [order] = orderRequests();
  expect(order.headers.get('Authorization')).toBe('Bearer customer-token');
  expect(order.body).toMatchObject({
    deliveryType: 'delivery',
    shippingAddress: { name: 'Ali Raza', email: '', phone: '03001234567', address: 'House 1, Model Town', city: 'Lahore' },
  });
  expect((order.body as { guest?: boolean }).guest).toBeUndefined();
  const patch = servedRequests().find((entry) => entry.method === 'PATCH');
  expect(patch?.url.pathname).toBe('/api/addresses/1');
  expect(patch?.body).toEqual({ city: 'Lahore' });
});

test('offline: Place order waits, with the cart’s message', async () => {
  stack();
  await renderWithProviders(<CheckoutScreen />);
  await screen.findByLabelText('Delivery charges, Choose your city');
  await act(async () => onlineManager.setOnline(false));
  expect(screen.getByText('You’re offline. Connect to the internet to check prices and place your order.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Place order' })).toBeDisabled();
  expect(within(screen.getByTestId('screen-checkout')).getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  expect(screen.getByTestId('order-agreement')).toBeOnTheScreen();
});

test('the order needs a log in (401): Log in instead of Place order, and no terms line', async () => {
  stack({ 'POST /api/orders': reply(401, { message: 'Unauthorized' }) });
  await renderWithProviders(<CheckoutScreen />);
  await screen.findByLabelText('Delivery charges, Choose your city');
  await userEvent.press(screen.getByRole('radio', { name: 'Pickup from shop' }));
  await fillDetails();
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  // On top, and in place of Place order.
  expect(await screen.findAllByText('Please log in to place your order.')).toHaveLength(2);
  expect(screen.getByRole('button', { name: 'Log in' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Place order' })).toBeNull();
  expect(screen.queryByTestId('order-agreement')).toBeNull();
});

test('under Place order, the website’s line: the terms and the return policy it is placed on', async () => {
  stack();
  await renderWithProviders(<CheckoutScreen />);
  await screen.findByLabelText('Delivery charges, Choose your city');
  expect(screen.getByTestId('order-agreement')).toHaveTextContent('By placing your order you agree to our Terms & conditions and Return & refund policy.');
  openSitePage.mockClear();
  await userEvent.press(screen.getByRole('link', { name: 'Terms & conditions' }));
  await userEvent.press(screen.getByRole('link', { name: 'Return & refund policy' }));
  expect(openSitePage.mock.calls.map(([path]) => path)).toEqual(['/terms', '/return-policy']);
});

test('instructions as the website’s field; past 500 characters: the counter and the message', async () => {
  stack();
  await renderWithProviders(<CheckoutScreen />);
  await screen.findByLabelText('Delivery charges, Choose your city');
  const field = screen.getByLabelText('Order Instructions (Optional)');
  expect(field.props.placeholder).toBe('Any special instructions for your order?');
  expect(field.props.maxLength).toBe(500);
  expect(screen.getByText('0/500 characters')).toBeOnTheScreen();
  // A paste isn't cut by maxLength in the tests: the app's own check stays the guard.
  await userEvent.paste(field, 'x'.repeat(512));
  expect(screen.getByText('512/500 characters')).toBeOnTheScreen();
  expect(screen.getByText('Order instructions can be at most 500 characters.')).toBeOnTheScreen();
});

describe('a server error keeps the order’s key (NON_FUNCTIONAL "Retry without duplicates")', () => {
  test('500, then 409 while the server holds the key, then the order it recovered: one key, one body', async () => {
    const answers = [
      reply(500, { message: 'Internal Server Error' }),
      reply(409, { message: 'This order is still being placed.', code: 'idempotency_in_progress' }),
      reply(201, { orderId: '131' }),
    ];
    stack({ 'POST /api/orders': () => answers.shift() });
    await renderWithProviders(<CheckoutScreen />);
    await screen.findByLabelText('Delivery charges, Choose your city');
    await userEvent.press(screen.getByRole('radio', { name: 'Pickup from shop' }));
    await fillDetails();
    await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
    expect(await screen.findByText(UNCONFIRMED_MESSAGE)).toBeOnTheScreen();
    // The server's words on top (the 500's own text is not shown: the website's wording for it).
    const failed = 'Something went wrong on our end while trying to place your order. Please try again in a moment.';
    expect(screen.getByText(failed)).toBeOnTheScreen();
    // A guest has no order list here: the order may exist, so changing it means asking the shop.
    expect(screen.getByTestId('try-again-note')).toHaveTextContent(
      'Try again sends your order as it was. It may already have been placed: to change it, call or WhatsApp us on 0324 7888 628.',
    );
    expect(screen.queryByRole('link', { name: 'go back to your cart' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Place order' })).toBeNull();
    await userEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(orderRequests()).toHaveLength(2));
    expect(await screen.findByText(UNCONFIRMED_MESSAGE)).toBeOnTheScreen();
    // The 409 is its own answer: the 500's words are gone.
    expect(screen.queryByText(failed)).toBeNull();
    await userEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/order-confirmation/131'));
    const requests = orderRequests();
    expect(requests).toHaveLength(3);
    expect(new Set(requests.map((request) => request.headers.get('Idempotency-Key'))).size).toBe(1);
    expect(new Set(requests.map((request) => JSON.stringify(request.body))).size).toBe(1);
  });

  test('a guest’s order recovered after a 502: its token is kept', async () => {
    const answers = [reply(502, { message: 'Bad Gateway' }), reply(201, { orderId: '132', guestToken: 'r'.repeat(43) })];
    stack({ 'POST /api/orders': () => answers.shift() });
    await renderWithProviders(<CheckoutScreen />);
    await screen.findByLabelText('Delivery charges, Choose your city');
    await userEvent.press(screen.getByRole('radio', { name: 'Pickup from shop' }));
    await fillDetails();
    await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
    await userEvent.press(await screen.findByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/order-confirmation/132'));
    expect(await getGuestToken('132')).toBe('r'.repeat(43));
  });
});

describe('a guest’s details remembered on the phone (the website’s guest-details)', () => {
  const saved = { name: 'Sara Ahmed', phone: '0300 1234567', email: 'sara@example.com', address: 'House 5, Street 2, Farid Town', city: 'Lahore' };
  const stored = async () => JSON.parse((await SecureStore.getItemAsync(GUEST_DETAILS_KEY)) ?? 'null') as Record<string, string> | null;
  const asGuest = async () => {
    await act(async () => {
      await loadSession();
    });
  };

  test('kept after a delivery order, with the city chosen', async () => {
    await asGuest();
    stack({ 'POST /api/orders': reply(201, { orderId: '150', guestToken: 'g'.repeat(43) }) });
    await renderWithProviders(<CheckoutScreen />);
    await screen.findByLabelText('Delivery charges, Choose your city');
    await fillDetails('0300 1234567');
    await chooseCity('Lahore');
    await userEvent.type(screen.getByLabelText('Address, required'), 'House 12, Street 4, Model Town');
    await screen.findByLabelText('Delivery charges, ₨240.12');
    await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/order-confirmation/150'));
    expect(await stored()).toEqual({ name: 'Sara Ahmed', phone: '0300 1234567', email: '', address: 'House 12, Street 4, Model Town', city: 'Lahore' });
  });

  test('filled in next time with "Not you?"; a pickup keeps the address and city; Clear forgets them', async () => {
    await SecureStore.setItemAsync(GUEST_DETAILS_KEY, JSON.stringify(saved));
    await asGuest();
    stack({ 'POST /api/orders': reply(201, { orderId: '151', guestToken: 'h'.repeat(43) }) });
    const view = await renderWithProviders(<CheckoutScreen />);
    expect(await screen.findByDisplayValue('Sara Ahmed')).toBeOnTheScreen();
    expect(screen.getByDisplayValue('House 5, Street 2, Farid Town')).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Not you? Clear saved details' })).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('radio', { name: 'Pickup from shop' }));
    await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/order-confirmation/151'));
    expect(await stored()).toEqual(saved);
    await view.unmount();

    addToCart(notebook, 5);
    await renderWithProviders(<CheckoutScreen />);
    await userEvent.press(await screen.findByRole('link', { name: 'Not you? Clear saved details' }));
    expect(screen.queryByDisplayValue('Sara Ahmed')).toBeNull();
    expect(screen.getByLabelText('Full name, required').props.value).toBe('');
    expect(screen.queryByRole('link', { name: 'Not you? Clear saved details' })).toBeNull();
    await waitFor(async () => expect(await stored()).toBeNull());
  });

  test('typing before they are read keeps what was typed', async () => {
    await SecureStore.setItemAsync(GUEST_DETAILS_KEY, JSON.stringify(saved));
    let release: () => void = () => {};
    const secure = jest.requireMock('expo-secure-store') as { getItemAsync: jest.Mock };
    const real = secure.getItemAsync.getMockImplementation()!;
    secure.getItemAsync.mockImplementation((key: string) =>
      key === GUEST_DETAILS_KEY ? new Promise((resolve) => (release = () => resolve(JSON.stringify(saved)))) : real(key),
    );
    try {
      await asGuest();
      stack();
      await renderWithProviders(<CheckoutScreen />);
      await screen.findByLabelText('Delivery charges, Choose your city');
      await userEvent.type(screen.getByLabelText('Full name, required'), 'Bilal');
      await act(async () => release());
      expect(screen.getByLabelText('Full name, required').props.value).toBe('Bilal');
      expect(screen.queryByDisplayValue('Sara Ahmed')).toBeNull();
      expect(screen.queryByRole('link', { name: 'Not you? Clear saved details' })).toBeNull();
    } finally {
      secure.getItemAsync.mockImplementation(real);
    }
  });

  test('a saved city no longer on the list: chosen again', async () => {
    await SecureStore.setItemAsync(GUEST_DETAILS_KEY, JSON.stringify({ ...saved, city: 'Multan' }));
    await asGuest();
    stack();
    await renderWithProviders(<CheckoutScreen />);
    expect(await screen.findByText("Multan isn't on our delivery list any more: please choose your city again.")).toBeOnTheScreen();
  });

  test('a logged-in customer never gets them, not even when the session ends on checkout', async () => {
    await SecureStore.setItemAsync(GUEST_DETAILS_KEY, JSON.stringify(saved));
    const secure = jest.requireMock('expo-secure-store') as { getItemAsync: jest.Mock };
    secure.getItemAsync.mockClear();
    await saveSession({ token: 'customer-token', expiresAt: Math.floor(Date.now() / 1000) + 3600 });
    stack({
      '/api/me': { user: { id: 9, name: 'Ali Raza', email: null, phone_number: '0300 7654321', address: 'House 1, Model Town' } },
      'GET /api/addresses': [],
    });
    await renderWithProviders(<CheckoutScreen />);
    expect(await screen.findByDisplayValue('Ali Raza')).toBeOnTheScreen();
    // A session that dies here (a refresh that fails) doesn't swap in a guest's details.
    await act(async () => {
      await clearSession();
    });
    await act(async () => {});
    expect(screen.getByDisplayValue('Ali Raza')).toBeOnTheScreen();
    expect(screen.queryByDisplayValue('Sara Ahmed')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Not you? Clear saved details' })).toBeNull();
    expect(secure.getItemAsync.mock.calls.filter(([key]) => key === GUEST_DETAILS_KEY)).toEqual([]);
  });
});

test('the order summary as the website’s: each line’s title, pieces of a pack and its problem; the minimum and cash on delivery', async () => {
  appStore.remove('cart');
  addToCart({ id: 8, product_id: 8, name: 'Gel Pens', price: '300', purchase: 'pack', packSize: 10 } as CartItem, 2);
  const packLine = {
    ...line,
    productId: 8,
    title: 'Gel Pens',
    name: 'Gel Pens',
    unitPrice: 300,
    originalPrice: 300,
    quantity: 2,
    problems: ['Only 1 pack of “Gel Pens” is available.'],
  };
  stack({
    '/api/settings': { ...settings, minimumOrderAmount: 1000 },
    'POST /api/cart/quote': (_url: URL, request: Served) => ({
      ...quoteFor(request.body as { deliveryType?: string; city?: string }),
      lines: [packLine],
      subtotal: 600,
      minimumOrderAmount: 1000,
    }),
  });
  await renderWithProviders(<CheckoutScreen />);
  // The line's problem comes with the server's quote: then the summary is final.
  expect(await screen.findByText('Only 1 pack of “Gel Pens” is available.')).toBeOnTheScreen();
  expect(within(screen.getByTestId('checkout-summary')).getByText('Gel Pens (Pack of 10) × 2 (20 pieces)')).toBeOnTheScreen();
  expect(within(screen.getByTestId('checkout-summary')).getByText('Minimum order: ₨1,000 in items, before delivery')).toBeOnTheScreen();
  expect(within(screen.getByTestId('checkout-summary')).getByText('Cash on delivery available')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('link', { name: 'Back to your cart' }));
  expect(router.navigate).toHaveBeenCalledWith('/cart');
});

describe('what VoiceOver and TalkBack are told', () => {
  const said = watchAnnouncements();

  test('Place order with fields wrong: their errors in one announcement, in the form’s order', async () => {
    stack();
    await renderWithProviders(<CheckoutScreen />);
    await screen.findByLabelText('Delivery charges, Choose your city');
    await userEvent.type(screen.getByLabelText('Email (optional)'), 'sara@');
    await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
    await settleAnnouncements();
    expect(said()).toEqual([
      'Please enter your full name. Please enter a valid email address, or leave it empty. Please enter a valid Pakistani mobile number, like 0300 1234567. Please choose your city from the list. Please enter your full address: house number, street, area and a nearby landmark.',
    ]);
  });

  test('a refusal: the error and its problems together, said again on the next refused tap', async () => {
    const refusals = [
      reply(422, { message: 'Refused', errors: ['Only 3 pieces of “Red Notebook” are available.', 'Only 2 pieces of “Blue Pen” are available.'] }),
      reply(422, { message: 'Refused', errors: ['Only 3 pieces of “Red Notebook” are available.', 'Only 2 pieces of “Blue Pen” are available.'] }),
    ];
    stack({ 'POST /api/orders': () => refusals.shift() });
    await renderWithProviders(<CheckoutScreen />);
    await screen.findByLabelText('Delivery charges, Choose your city');
    await userEvent.press(screen.getByRole('radio', { name: 'Pickup from shop' }));
    await fillDetails();
    await settleAnnouncements();
    expect(said()).toEqual([]);
    await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
    await screen.findByText('Your order could not be placed:');
    await settleAnnouncements();
    const refused = 'Your order could not be placed: Only 3 pieces of “Red Notebook” are available. Only 2 pieces of “Blue Pen” are available.';
    expect(said()).toEqual([refused]);
    await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
    await waitFor(() => expect(orderRequests()).toHaveLength(2));
    await screen.findByText('Your order could not be placed:');
    await settleAnnouncements();
    expect(said()).toEqual([refused, refused]);
  });

  test('no answer after the retries: the outcome is said', async () => {
    stack({ 'POST /api/orders': () => networkDown() });
    await renderWithProviders(<CheckoutScreen />);
    await screen.findByLabelText('Delivery charges, Choose your city');
    await userEvent.press(screen.getByRole('radio', { name: 'Pickup from shop' }));
    await fillDetails();
    await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
    await screen.findByText(UNCONFIRMED_MESSAGE);
    await settleAnnouncements();
    expect(said()).toEqual([UNCONFIRMED_MESSAGE]);
  });

  test('a 401: "Please log in to place your order." said once, though shown twice', async () => {
    stack({ 'POST /api/orders': reply(401, { message: 'Unauthorized' }) });
    await renderWithProviders(<CheckoutScreen />);
    await screen.findByLabelText('Delivery charges, Choose your city');
    await userEvent.press(screen.getByRole('radio', { name: 'Pickup from shop' }));
    await fillDetails();
    await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
    await screen.findAllByText('Please log in to place your order.');
    await settleAnnouncements();
    expect(said()).toEqual(['Please log in to place your order.']);
  });

  test('the address limit is said as it appears; a day off is the screen’s content, not said', async () => {
    await saveSession({ token: 'customer-token', expiresAt: Math.floor(Date.now() / 1000) + 3600 });
    stack({
      '/api/ordering': {
        open: false,
        message: null,
        today: '2026-12-02',
        todayLabel: 'Wed 2 Dec',
        nextOpenDate: '2026-12-03',
        nextOpenLabel: 'tomorrow',
        options: [],
      },
      '/api/me': { user: { id: 9, name: 'Ali Raza', email: null, phone_number: '0300 1234567', address: 'House 1, Model Town' } },
      'GET /api/addresses': [1, 2, 3, 4, 5].map((id) => ({ id, label: `Place ${id}`, address: `House ${id}, Farid Town`, city: 'Sahiwal' })),
    });
    await renderWithProviders(<CheckoutScreen />);
    await screen.findByText('The shop is closed today');
    await screen.findByText('Your saved addresses');
    await settleAnnouncements();
    expect(said()).toEqual([]);
    await userEvent.press(screen.getByRole('checkbox', { name: 'Save this address to my account' }));
    await settleAnnouncements();
    expect(said()).toEqual(['You can save at most 5 addresses. Remove one first.']);
  });
});

describe('paying online', () => {
  const ALL = ['payfast_card', 'payfast_easypaisa', 'payfast_jazzcash'];
  const offered = (methods = ALL, enabled = true) => ({
    ...settings,
    onlinePayments: { enabled, provider: 'payfast', mode: 'sandbox', methods, timeoutMinutes: 30 },
  });
  const config = (onlinePayments: boolean) => ({ flags: { push: false, onlinePayments, courierTracking: true } });
  const online = (extra: Record<string, unknown> = {}) => stack({ '/api/settings': offered(), '/api/app/config': config(true), ...extra });
  const EASYPAISA = /^Easypaisa, /;

  beforeEach(() => {
    appStore.remove(PENDING_KEY);
    __resetStartsForTests();
  });

  test.each([
    ['the app’s switch is off', { '/api/settings': offered(), '/api/app/config': config(false) }],
    ['the shop’s switch is off', { '/api/settings': offered(ALL, false), '/api/app/config': config(true) }],
    ['the app’s switch isn’t known', { '/api/settings': offered(), '/api/app/config': reply(500, {}) }],
  ])('%s: cash on delivery only', async (_when, routes) => {
    stack(routes);
    await renderWithProviders(<CheckoutScreen />);
    await screen.findByLabelText('Delivery charges, Choose your city');
    await waitFor(() => expect(servedRequests().some((entry) => entry.url.pathname === '/api/app/config')).toBe(true));
    expect(screen.queryByRole('radio', { name: EASYPAISA })).toBeNull();
    expect(screen.getByRole('radio', { name: /^Cash on delivery/ })).toBeChecked();
  });

  test('only the ways the shop lists; cash stays chosen until another is picked', async () => {
    online({ '/api/settings': offered(['payfast_easypaisa']) });
    await renderWithProviders(<CheckoutScreen />);
    expect(await screen.findByRole('radio', { name: EASYPAISA })).not.toBeChecked();
    expect(screen.getByRole('radio', { name: /^Cash on delivery/ })).toBeChecked();
    expect(screen.queryByRole('radio', { name: /^JazzCash/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Place order' })).toBeOnTheScreen();
  });

  test('placed unpaid, remembered with its cart, then the Payment screen starts the payment', async () => {
    // The price as the catalog's lines hold it (a number, as the contract asks).
    clearCart();
    addToCart({ ...notebook, price: 120 }, 5);
    online({ 'POST /api/orders': reply(201, { orderId: '128', guestToken: 'g'.repeat(43) }) });
    await renderWithProviders(<CheckoutScreen />);
    await fillDetails();
    await chooseCity('Lahore');
    await userEvent.type(screen.getByLabelText('Address, required'), 'House 12, Street 4, Model Town');
    await screen.findByLabelText('Delivery charges, ₨240.12');
    await userEvent.press(await screen.findByRole('radio', { name: EASYPAISA }));
    expect(
      screen.getByText(
        'After you place the order you go to PayFast to pay ₨840. Your card, bank or wallet details are entered there, never in this app. The order is held for you for 30 minutes while you pay. (Test mode: no real money is taken.)',
      ),
    ).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Place order and pay' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/payment/128'));
    const [request, ...more] = orderRequests();
    expect(more).toEqual([]);
    expect(request.body).toMatchObject({ guest: true, paymentMethod: 'payfast_easypaisa', total: 840 });
    expect(requestErrors('/api/orders', 'POST', request.body)).toEqual([]);
    expect(startRequested('128')).toBe(true);
    expect(pendingPayments()).toMatchObject([{ orderId: '128', guest: true, lines: [{ id: 7, quantity: 5 }] }]);
    expect(readCart()).toEqual([]);
    expect(await getGuestToken('128')).toBe('g'.repeat(43));
  });

  test('switched off meanwhile: the server’s words, the offer asked again, cash on delivery chosen', async () => {
    let on = true;
    online({
      '/api/app/config': () => config(on),
      'POST /api/orders': () => {
        on = false;
        return reply(422, { error: 'Online payment is not available right now. Please choose cash on delivery.' });
      },
    });
    await renderWithProviders(<CheckoutScreen />);
    await fillDetails();
    await userEvent.press(screen.getByRole('radio', { name: /^Pickup from shop/ }));
    await userEvent.press(await screen.findByRole('radio', { name: EASYPAISA }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Place order and pay' })).toBeEnabled());
    await userEvent.press(screen.getByRole('button', { name: 'Place order and pay' }));
    expect(await screen.findByText('Online payment is not available right now. Please choose cash on delivery.')).toBeOnTheScreen();
    await waitFor(() => expect(screen.queryByRole('radio', { name: EASYPAISA })).toBeNull());
    expect(screen.getByRole('radio', { name: /^Cash at pickup/ })).toBeChecked();
    expect(pendingPayments()).toEqual([]);
    expect(readCart()).toHaveLength(1);
  });
});
