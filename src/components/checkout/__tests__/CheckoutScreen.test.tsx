import { onlineManager } from '@tanstack/react-query';
import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import * as Location from 'expo-location';

import { getGuestToken, saveSession, __resetSessionForTests } from '@/auth/session';
import { addToCart, readCart, type CartItem } from '@/cart/cart';
import { CheckoutScreen } from '@/components/checkout/CheckoutScreen';
import { appStore } from '@/storage/kv';
import { networkDown, renderWithProviders, reply, serveApi, servedRequests, type Served } from '@/test/render';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
const { router } = jest.requireMock('expo-router') as { router: { replace: jest.Mock; navigate: jest.Mock } };

// Retries of a lost answer wait 1, 3 and 9 s: not in tests.
jest.mock('@/checkout/placeOrder', () => {
  const actual = jest.requireActual('@/checkout/placeOrder');
  return { ...actual, sendAttempt: (attempt: unknown) => actual.sendAttempt(attempt, async () => {}) };
});

jest.mock('@/config/maps', () => ({ mapsAvailable: jest.fn(() => false) }));
const { mapsAvailable } = jest.requireMock('@/config/maps') as { mapsAvailable: jest.Mock };

const notebook: CartItem = { id: 7, product_id: 7, name: 'Red Notebook', price: '120' };

const settings = (overrides: Record<string, unknown> = {}) => ({
  deliveryPricing: 'flat',
  deliveryCharge: 150,
  freeDeliveryThreshold: 2000,
  minimumOrderAmount: 0,
  urgentEnabled: true,
  urgentCharge: 300,
  placesEnabled: false,
  storeLocation: { lat: 30.6682, lng: 73.1114 },
  deliveryMaxKm: 9,
  ...overrides,
});

const quote = (overrides: Record<string, unknown> = {}) => ({
  ok: true,
  lines: [
    {
      productId: 7,
      title: 'Red Notebook',
      name: 'Red Notebook',
      unitPrice: 120,
      originalPrice: 120,
      quantity: 5,
      available: null,
      problems: [],
      priceChanged: false,
    },
  ],
  subtotal: 600,
  deliveryCharges: 150,
  roundingAdjustment: 0,
  total: 750,
  delivery: { status: 'priced', distanceKm: null, option: 'normal' },
  ...settings(),
  ...overrides,
});

const slots = [
  { id: '2026-11-23 14:00-16:00', date: '2026-11-23', label: '2:00 PM – 4:00 PM', sub: '', dateLabel: 'Today', disabled: false },
  { id: '2026-11-24 11:00-13:00', date: '2026-11-24', label: '11:00 AM – 1:00 PM', sub: '', dateLabel: 'Tomorrow', disabled: false },
];
const open = { open: true, message: null, today: '2026-11-23', todayLabel: 'Today', options: slots };

const orderRequests = () => servedRequests().filter((entry) => entry.method === 'POST' && entry.url.pathname === '/api/orders');
const lastQuote = (): Served =>
  servedRequests()
    .filter((entry) => entry.url.pathname === '/api/cart/quote')
    .at(-1)!;

beforeEach(async () => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  appStore.remove('cart');
  router.replace.mockReset();
  router.navigate.mockReset();
  mapsAvailable.mockReturnValue(false);
  __resetSessionForTests();
  addToCart(notebook, 5);
});
afterEach(() => act(async () => onlineManager.setOnline(true)));

async function fillGuest({ phone = '+92 300 1234567' } = {}) {
  await userEvent.type(screen.getByLabelText('Full name, required'), 'Sara Ahmed');
  await userEvent.type(screen.getByLabelText('Phone number, required'), phone);
  await userEvent.type(screen.getByLabelText('Address, required'), 'House 12, Street 4, Farid Town, Sahiwal');
}

test('a guest’s details are checked on their fields', async () => {
  serveApi({ '/api/settings': settings(), '/api/ordering': open, 'POST /api/cart/quote': quote() });
  await renderWithProviders(<CheckoutScreen />);
  expect(screen.getByText('No account needed.', { exact: false })).toBeOnTheScreen();
  await screen.findByLabelText('Total, ₨750');
  await userEvent.type(screen.getByLabelText('Full name, required'), 'S');
  await userEvent.type(screen.getByLabelText('Email (optional)'), 'sara@');
  await userEvent.type(screen.getByLabelText('Phone number, required'), '0300 12345');
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  expect(screen.getByText('Please enter your full name.')).toBeOnTheScreen();
  expect(screen.getByText('Please enter a valid email address, or leave it empty.')).toBeOnTheScreen();
  expect(screen.getByText('Please enter a valid Pakistani mobile number, like 0300 1234567.')).toBeOnTheScreen();
  expect(screen.getByText('Please enter your full address: house number, street, area and a nearby landmark.')).toBeOnTheScreen();
  expect(orderRequests()).toHaveLength(0);
});

test('a guest’s order: the fresh quote’s numbers, one Idempotency-Key, then the confirmation', async () => {
  serveApi({
    '/api/settings': settings(),
    '/api/ordering': open,
    'POST /api/cart/quote': quote(),
    'POST /api/orders': reply(201, { orderId: '128', guestToken: 'g'.repeat(43) }),
  });
  await renderWithProviders(<CheckoutScreen />);
  expect(await screen.findByLabelText('Total, ₨750')).toBeOnTheScreen();
  expect(screen.getByText('A fixed delivery charge of ₨150; free on orders of ₨2,000 or more.')).toBeOnTheScreen();
  await fillGuest();
  await userEvent.type(screen.getByLabelText('Order instructions (optional)'), 'Call before coming');
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/order-confirmation/128'));
  const [order] = orderRequests();
  expect(order.headers.get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
  expect(order.headers.get('Authorization')).toBeNull();
  expect(order.body).toEqual({
    guest: true,
    items: [{ id: 7, product_id: 7, name: 'Red Notebook', price: '120', quantity: 5 }],
    shippingAddress: { name: 'Sara Ahmed', email: '', phone: '03001234567', address: 'House 12, Street 4, Farid Town, Sahiwal' },
    paymentMethod: 'cod',
    deliveryOption: 'normal',
    instructions: 'Call before coming',
    subtotal: 600,
    deliveryCharges: 150,
    total: 750,
  });
  expect(readCart()).toEqual([]);
  expect(await getGuestToken('128')).toBe('g'.repeat(43));
});

test('no answer after the retries: the order may exist, Try again sends the same tap again', async () => {
  let down = true;
  serveApi({
    '/api/settings': settings(),
    '/api/ordering': open,
    'POST /api/cart/quote': quote(),
    'POST /api/orders': () => (down ? networkDown() : reply(201, { orderId: '129', guestToken: 'h'.repeat(43) })),
  });
  await renderWithProviders(<CheckoutScreen />);
  await screen.findByLabelText('Total, ₨750');
  await fillGuest();
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  expect(await screen.findByText('We couldn’t confirm your order. Check My orders before trying again.')).toBeOnTheScreen();
  expect(orderRequests()).toHaveLength(4);
  expect(screen.queryByRole('button', { name: 'My orders' })).toBeNull();
  down = false;
  await userEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/order-confirmation/129'));
  const requests = orderRequests();
  expect(new Set(requests.map((request) => request.headers.get('Idempotency-Key'))).size).toBe(1);
  expect(new Set(requests.map((request) => JSON.stringify(request.body))).size).toBe(1);
});

test('refusals: a slot gone, several reasons, and the guest’s rate limit', async () => {
  const refusals = [
    reply(422, {
      message: 'That delivery time is no longer available. Please choose another one.',
      errors: ['That delivery time is no longer available. Please choose another one.'],
      code: 'slot_unavailable',
    }),
    reply(422, {
      message: 'Refused',
      errors: ['Only 3 pieces of "Red Notebook" are available.', "Urgent delivery isn't offered right now. Please choose normal delivery."],
    }),
    reply(429, { message: 'Too Many Requests', error: 'Too Many Requests' }, { 'Retry-After': '600' }),
  ];
  serveApi({ '/api/settings': settings(), '/api/ordering': open, 'POST /api/cart/quote': quote(), 'POST /api/orders': () => refusals.shift() });
  await renderWithProviders(<CheckoutScreen />);
  await screen.findByLabelText('Total, ₨750');
  await fillGuest();
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  expect(await screen.findByText('That delivery time is no longer available. Please choose another one.')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  expect(await screen.findByText('Your order could not be placed:')).toBeOnTheScreen();
  expect(screen.getByText('• Only 3 pieces of "Red Notebook" are available.')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  expect(
    await screen.findByText('Too many orders from this phone number or network. Please try again later, or call or WhatsApp us to order.'),
  ).toBeOnTheScreen();
  // Each tap was its own attempt: a new key every time.
  expect(new Set(orderRequests().map((request) => request.headers.get('Idempotency-Key'))).size).toBe(3);
});

test('urgent delivery: the times by day, one required, sent with the order', async () => {
  serveApi({
    '/api/settings': settings(),
    '/api/ordering': open,
    'POST /api/cart/quote': (_url: URL, request: Served) =>
      (request.body as { deliveryOption?: string }).deliveryOption === 'urgent'
        ? quote({ deliveryCharges: 300, total: 900, delivery: { status: 'priced', distanceKm: null, option: 'urgent' } })
        : quote(),
    'POST /api/orders': reply(201, { orderId: '130', guestToken: 'u'.repeat(43) }),
  });
  await renderWithProviders(<CheckoutScreen />);
  await screen.findByLabelText('Total, ₨750');
  await userEvent.press(screen.getByRole('radio', { name: 'Urgent delivery, Within the city, at a delivery time you choose. · ₨300' }));
  expect(await screen.findByLabelText('Total, ₨900')).toBeOnTheScreen();
  expect(screen.getByText('Today')).toBeOnTheScreen();
  expect(screen.getByText('Tomorrow')).toBeOnTheScreen();
  await fillGuest();
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  expect(screen.getByText('A delivery time slot is required to place your order.')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Tomorrow, 11:00 AM – 1:00 PM' }));
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/order-confirmation/130'));
  expect(orderRequests()[0].body).toMatchObject({ deliveryOption: 'urgent', deliverySlot: '2026-11-24 11:00-13:00', deliveryCharges: 300, total: 900 });
});

test('priced by distance, without a map: no pin, the shop confirms the charge, urgent off', async () => {
  const toConfirm = quote({
    ...settings({ deliveryPricing: 'distance' }),
    deliveryCharges: 0,
    total: 600,
    delivery: { status: 'to_confirm', distanceKm: null, problem: null, message: 'Delivery charges will be discussed. The shopkeeper will tell you.' },
  });
  serveApi({
    '/api/settings': settings({ deliveryPricing: 'distance' }),
    '/api/ordering': open,
    'POST /api/cart/quote': toConfirm,
    'POST /api/orders': reply(201, { orderId: '131', guestToken: 'd'.repeat(43) }),
  });
  await renderWithProviders(<CheckoutScreen />);
  expect(await screen.findByText('Delivery charges will be discussed. The shopkeeper will tell you.')).toBeOnTheScreen();
  expect(screen.queryByTestId('delivery-map')).toBeNull();
  expect(screen.getByText('Urgent delivery is only available inside our delivery area. Please choose normal delivery.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Delivery charges, To be confirmed')).toBeOnTheScreen();
  expect(screen.getAllByLabelText('Total, ₨600 + delivery').length).toBeGreaterThan(0);
  expect(lastQuote().body).toMatchObject({ noDeliveryPin: true, deliveryOption: 'normal' });
  await fillGuest();
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/order-confirmation/131'));
  expect(orderRequests()[0].body).toMatchObject({ noDeliveryPin: true, deliveryCharges: 0, total: 600 });
});

test('place search puts the pin, and the phone’s location is asked only on its button', async () => {
  serveApi({
    '/api/settings': settings({ deliveryPricing: 'distance', placesEnabled: true }),
    '/api/ordering': open,
    'POST /api/cart/quote': (_url: URL, request: Served) =>
      (request.body as { deliveryLocation?: unknown }).deliveryLocation
        ? quote({ deliveryPricing: 'distance', deliveryCharges: 61.5, total: 661.5, delivery: { status: 'priced', distanceKm: 4.1 } })
        : quote({ deliveryPricing: 'distance', deliveryCharges: 0, total: 600, delivery: { status: 'to_confirm', distanceKm: null } }),
    '/api/places/autocomplete': {
      enabled: true,
      suggestions: [{ placeId: 'place-farid-town', label: 'Farid Town, Sahiwal, Pakistan', main: 'Farid Town', secondary: 'Sahiwal, Pakistan' }],
    },
    '/api/places/place-farid-town': { placeId: 'place-farid-town', address: 'Farid Town, Sahiwal, Pakistan', city: 'Sahiwal', lat: 30.66, lng: 73.1 },
  });
  await renderWithProviders(<CheckoutScreen />);
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  await userEvent.type(await screen.findByLabelText('Search your city or area'), 'Farid');
  await userEvent.press(await screen.findByRole('button', { name: 'Farid Town, Sahiwal, Pakistan' }));
  expect(await screen.findByText('Delivery ₨61.50 (4.1 km)')).toBeOnTheScreen();
  expect(screen.queryByText('Powered by Google')).toBeNull();
  expect(lastQuote().body).toMatchObject({ deliveryLocation: { lat: 30.66, lng: 73.1 } });
  const session = servedRequests()
    .find((entry) => entry.url.pathname === '/api/places/place-farid-town')!
    .url.searchParams.get('session');
  expect(session).toMatch(/^[0-9a-f-]{36}$/);

  (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'denied', granted: false, canAskAgain: false });
  await userEvent.press(screen.getByRole('button', { name: 'Use my current location' }));
  expect(
    await screen.findByText('Location permission is off. You can search your city or area instead, or allow location for BDH in your phone’s settings.'),
  ).toBeOnTheScreen();
});

test('with a Maps key the map is drawn with the shop’s area', async () => {
  mapsAvailable.mockReturnValue(true);
  serveApi({
    '/api/settings': settings({ deliveryPricing: 'distance' }),
    '/api/ordering': open,
    'POST /api/cart/quote': quote({
      deliveryPricing: 'distance',
      deliveryCharges: null,
      total: null,
      delivery: { status: 'needs_location', distanceKm: null },
    }),
  });
  await renderWithProviders(<CheckoutScreen />);
  expect(await screen.findByTestId('delivery-map')).toBeOnTheScreen();
  expect(screen.getByTestId('map-area')).toBeOnTheScreen();
  expect(screen.getByText('Drag the pin, or tap the map where it should be. Use + and − to zoom.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Place order' })).toBeDisabled();
});

test('a customer: details and saved addresses fill in, Remove, the limit, and the order with the token', async () => {
  await saveSession({ token: 'customer-token', expiresAt: Math.floor(Date.now() / 1000) + 3600 });
  const saved = [1, 2, 3, 4, 5].map((id) => ({
    id,
    label: id === 1 ? 'Home' : `Place ${id}`,
    address: `House ${id}, Farid Town, Sahiwal`,
    place: null,
    location: null,
  }));
  serveApi({
    '/api/settings': settings(),
    '/api/ordering': open,
    'POST /api/cart/quote': quote(),
    '/api/me': { user: { id: 9, name: 'Ali Raza', email: null, phone_number: '0300 1234567', address: 'House 1, Farid Town, Sahiwal' } },
    'GET /api/addresses': saved,
    'DELETE /api/addresses': reply(204, null),
    'POST /api/orders': reply(201, { orderId: '140' }),
  });
  await renderWithProviders(<CheckoutScreen />);
  expect(await screen.findByDisplayValue('Ali Raza')).toBeOnTheScreen();
  expect(screen.queryByText('No account needed.', { exact: false })).toBeNull();
  expect(await screen.findByText('Your saved addresses')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('checkbox', { name: 'Save this address to my account' }));
  expect(screen.getByText('You can save at most 5 addresses. Remove one first.')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Remove saved address Place 5' }));
  await waitFor(() => expect(servedRequests().some((entry) => entry.method === 'DELETE' && entry.url.pathname === '/api/addresses/5')).toBe(true));
  await userEvent.press(screen.getByRole('radio', { name: 'Place 2, House 2, Farid Town, Sahiwal' }));
  expect(screen.getByDisplayValue('House 2, Farid Town, Sahiwal')).toBeOnTheScreen();
  await screen.findByLabelText('Total, ₨750');
  await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/order-confirmation/140'));
  const [order] = orderRequests();
  expect(order.headers.get('Authorization')).toBe('Bearer customer-token');
  expect(order.body).toMatchObject({ shippingAddress: { name: 'Ali Raza', email: '', phone: '03001234567', address: 'House 2, Farid Town, Sahiwal' } });
  expect((order.body as { guest?: boolean }).guest).toBeUndefined();
});

test('offline: Place order waits, with the cart’s message', async () => {
  serveApi({ '/api/settings': settings(), '/api/ordering': open, 'POST /api/cart/quote': quote() });
  await renderWithProviders(<CheckoutScreen />);
  await screen.findByLabelText('Total, ₨750');
  await act(async () => onlineManager.setOnline(false));
  expect(screen.getByText('You’re offline. Connect to the internet to check prices and place your order.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Place order' })).toBeDisabled();
  expect(within(screen.getByTestId('screen-checkout')).getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
});

test('instructions past 500 characters: the counter and the message', async () => {
  serveApi({ '/api/settings': settings(), '/api/ordering': open, 'POST /api/cart/quote': quote() });
  await renderWithProviders(<CheckoutScreen />);
  await screen.findByLabelText('Total, ₨750');
  await userEvent.paste(screen.getByLabelText('Order instructions (optional)'), 'x'.repeat(512));
  expect(screen.getByText('512 / 500')).toBeOnTheScreen();
  expect(screen.getByText('Order instructions can be at most 500 characters.')).toBeOnTheScreen();
});
