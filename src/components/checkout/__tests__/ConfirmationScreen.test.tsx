import { dehydrate, hydrate, onlineManager } from '@tanstack/react-query';
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';

import { saveGuestToken, saveSession, __resetSessionForTests } from '@/auth/session';
import { redirectSystemPath } from '@/navigation/incomingLink';
import { CACHE_SCHEMA_VERSION, deserializeCache, persistOptions, serializeCache } from '@/offline/queryClient';
import { ConfirmationScreen } from '@/components/checkout/ConfirmationScreen';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';
import { renderWithProviders, reply, serveApi, servedRequests, testQueryClient, withProviders } from '@/test/render';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
}));
const mockParams = { orderId: '128' };
const { router } = jest.requireMock('expo-router') as { router: { navigate: jest.Mock } };

const TOKEN = 'g'.repeat(43);

const order = (overrides: Record<string, unknown> = {}) => ({
  id: '128',
  userId: null,
  items: [
    { id: 4, name: 'Geometry Box', price: 100, image: null, quantity: 4 },
    { id: 7, name: 'Red Notebook', price: 120, image: null, quantity: 4 },
  ],
  shippingAddress: { name: 'Sara Ahmed', email: null, phone: '03001234567', address: 'House 12, Street 4, Farid Town, Sahiwal', city: null, zipCode: null },
  paymentMethod: 'cod',
  deliverySlot: 'Normal delivery (within 7 days)',
  subtotal: '880.0',
  deliveryCharges: '61.5',
  roundingAdjustment: -0.5,
  total: 941,
  status: 'pending',
  guest: true,
  createdAt: '2026-11-23T10:00:00Z',
  ...overrides,
});

beforeEach(() => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  __resetSessionForTests();
  router.navigate.mockReset();
  mockParams.orderId = '128';
});
// Online again only after jest.setup's accessibility audit, which runs first among the file's hooks, so
// the audit sees an offline test's own screen, not the next state.
afterEach(() => act(async () => onlineManager.setOnline(true)));

test('a guest’s order, read with its link’s token in the body, and Copy link', async () => {
  await saveGuestToken('128', TOKEN);
  serveApi({ 'POST /api/orders/128/guest': order(), '/api/settings': { whatsappConfirmation: true } });
  await renderWithProviders(<ConfirmationScreen />);
  expect(await screen.findByText('Order confirmed!')).toBeOnTheScreen();
  expect(screen.getByText('Thank you for your order · Order #128')).toBeOnTheScreen();
  const asked = servedRequests().find((entry) => entry.url.pathname === '/api/orders/128/guest')!;
  expect(asked.body).toEqual({ token: TOKEN });
  expect(asked.url.search).toBe('');
  expect(screen.getByText(/We’ll send you a WhatsApp message to confirm your order/)).toBeOnTheScreen();
  // The status, and the address card as the website's: a guest order's phone from the address, no email line without one.
  expect(screen.getByLabelText('Order status: Pending')).toBeOnTheScreen();
  expect(screen.getByTestId('order-address')).toHaveTextContent('Sara AhmedHouse 12, Street 4, Farid Town, SahiwalPhone: 03001234567', { exact: true });
  expect(screen.getByText('Normal delivery (within 7 days)')).toBeOnTheScreen();
  expect(screen.getByText('Cash on delivery')).toBeOnTheScreen();
  expect(screen.getByLabelText('Rounding adjustment, −₨0.50')).toBeOnTheScreen();
  expect(screen.getByLabelText('Total, ₨941')).toBeOnTheScreen();
  expect(screen.getByText('Keep this page’s link to check your order later.')).toBeOnTheScreen();
  expect(screen.getByText('Keep this page’s link: it is how you can see your order again')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'View my orders' })).toBeNull();
  await userEvent.press(screen.getByRole('button', { name: 'Copy link' }));
  // The website's address (jest.env.ts), not the API's.
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith(`https://www.example.com/order-confirmation/128#t=${TOKEN}`);
  expect(screen.getByText('Link copied')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Continue shopping' }));
  expect(router.navigate).toHaveBeenCalledWith('/products');
});

test('a customer’s older order with their session; its charge still to be confirmed', async () => {
  await saveSession({ token: 'customer-token', expiresAt: Math.floor(Date.now() / 1000) + 3600 });
  serveApi({
    'GET /api/orders/128': order({
      guest: undefined,
      userPhoneNumber: '03111234567',
      shippingAddress: { name: 'Ali Raza', email: 'ali@example.com', phone: '03001234567', address: 'House 12', city: 'Sahiwal', zipCode: '57000' },
      deliveryCharges: '0.0',
      deliveryChargePending: true,
      roundingAdjustment: undefined,
      total: 880,
    }),
    '/api/settings': { whatsappConfirmation: false },
  });
  await renderWithProviders(<ConfirmationScreen />);
  expect(await screen.findByText('Order confirmed!')).toBeOnTheScreen();
  // A customer's phone is the account's, as the website's card; the address as "address, city zip".
  expect(screen.getByTestId('order-address')).toHaveTextContent('Ali RazaHouse 12, Sahiwal 57000Phone: 03111234567Email: ali@example.com', { exact: true });
  expect(
    servedRequests()
      .find((entry) => entry.url.pathname === '/api/orders/128')!
      .headers.get('Authorization'),
  ).toBe('Bearer customer-token');
  expect(screen.getByLabelText('Delivery charges, To be confirmed by the shop')).toBeOnTheScreen();
  expect(screen.getByLabelText('Total, ₨880 + delivery')).toBeOnTheScreen();
  expect(screen.getByText('Delivery charges will be discussed. The shopkeeper will tell you.')).toBeOnTheScreen();
  expect(screen.queryByText(/WhatsApp message/)).toBeNull();
  expect(screen.getByText('You will receive a confirmation email shortly')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'View my orders' }));
  expect(router.navigate).toHaveBeenCalledWith('/orders');
});

test('an order that isn’t there, and one that needs the customer to log in', async () => {
  await saveGuestToken('128', TOKEN);
  serveApi({ 'POST /api/orders/128/guest': reply(404, { message: 'Order not found' }) });
  await renderWithProviders(<ConfirmationScreen />);
  expect(await screen.findByText('Order not found')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Back to shopping' }));
  expect(router.navigate).toHaveBeenCalledWith('/products');
});

test('no guest token and no session: log in to see it', async () => {
  serveApi({});
  await renderWithProviders(<ConfirmationScreen />);
  expect(await screen.findByText('Please log in to see this order.')).toBeOnTheScreen();
});

test('a pickup order: the outlet instead of an address, and a free pickup', async () => {
  await saveGuestToken('128', TOKEN);
  serveApi({
    'POST /api/orders/128/guest': order({
      deliveryType: 'pickup',
      deliverySlot: 'Pickup from shop',
      deliveryCharges: '0.0',
      roundingAdjustment: undefined,
      total: 880,
      shippingAddress: { name: 'Sara Ahmed', email: 'sara@example.com', phone: '03001234567', address: 'House 12', city: 'Sahiwal', zipCode: null },
    }),
    '/api/settings': { whatsappConfirmation: false },
  });
  await renderWithProviders(<ConfirmationScreen />);
  expect(await screen.findByText('Order confirmed!')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Pickup from shop' })).toBeOnTheScreen();
  expect(screen.getByTestId('pickup-details')).toBeOnTheScreen();
  expect(screen.getByText('Delivery')).toBeOnTheScreen();
  expect(screen.getAllByText('Pickup from shop').length).toBeGreaterThan(1);
  expect(screen.getByLabelText('Delivery charges, Free (pickup)')).toBeOnTheScreen();
  // A pickup shows no address, as the website's card.
  expect(screen.getByTestId('order-address')).toHaveTextContent('Sara AhmedPhone: 03001234567Email: sara@example.com', { exact: true });
});

describe('a website order link (#t=) opening the app', () => {
  const OTHER = 'h'.repeat(43);

  test('while the screen asks to log in for that order: the order shows', async () => {
    serveApi({ 'POST /api/orders/128/guest': order(), '/api/settings': { whatsappConfirmation: false } });
    await renderWithProviders(<ConfirmationScreen />);
    expect(await screen.findByTestId('confirmation-login')).toBeOnTheScreen();
    await act(async () => {
      await redirectSystemPath({ path: `bdh://order-confirmation/128#t=${TOKEN}`, initial: false });
    });
    expect(await screen.findByText('Order confirmed!')).toBeOnTheScreen();
    expect(servedRequests().find((entry) => entry.url.pathname === '/api/orders/128/guest')!.body).toEqual({ token: TOKEN });
  });

  test('a wrong token from an earlier link gives way to the right one', async () => {
    serveApi({
      'POST /api/orders/128/guest': (_url: URL, request: { body?: unknown }) =>
        (request.body as { token?: string }).token === TOKEN ? order() : reply(404, { message: 'Order not found' }),
      '/api/settings': { whatsappConfirmation: false },
    });
    await redirectSystemPath({ path: `bdh://order-confirmation/128#t=${OTHER}`, initial: true });
    await renderWithProviders(<ConfirmationScreen />);
    expect(await screen.findByTestId('confirmation-not-found')).toBeOnTheScreen();
    await act(async () => {
      await redirectSystemPath({ path: `bdh://order-confirmation/128#t=${TOKEN}`, initial: false });
    });
    expect(await screen.findByText('Order confirmed!')).toBeOnTheScreen();
  });

  test('a logged-in customer opening a guest’s link: the order is read with the link’s token', async () => {
    await saveSession({ token: 'customer-token', expiresAt: Math.floor(Date.now() / 1000) + 3600 });
    serveApi({ 'POST /api/orders/128/guest': order(), '/api/settings': { whatsappConfirmation: false } });
    await redirectSystemPath({ path: `bdh://order-confirmation/128#t=${TOKEN}`, initial: true });
    await renderWithProviders(<ConfirmationScreen />);
    expect(await screen.findByText('Order confirmed!')).toBeOnTheScreen();
    const paths = servedRequests().map((entry) => `${entry.method} ${entry.url.pathname}`);
    expect(paths).toContain('POST /api/orders/128/guest');
    expect(paths).not.toContain('GET /api/orders/128');
    expect(screen.getByTestId('confirmation-scroll').props.refreshControl).toBeDefined();
  });

  test('the screen opened again for another order (a push, no link) never asks with the last order’s token', async () => {
    await saveGuestToken('128', TOKEN);
    await saveGuestToken('129', OTHER);
    serveApi({
      'POST /api/orders/128/guest': order(),
      'POST /api/orders/129/guest': order({ id: '129' }),
      '/api/settings': { whatsappConfirmation: false },
    });
    const shown = await renderWithProviders(<ConfirmationScreen />);
    expect(await screen.findByText('Thank you for your order · Order #128')).toBeOnTheScreen();
    mockParams.orderId = '129';
    await shown.rerender(withProviders(<ConfirmationScreen />, shown.client));
    expect(await screen.findByText('Thank you for your order · Order #129')).toBeOnTheScreen();
    expect(
      servedRequests()
        .filter((entry) => entry.url.pathname === '/api/orders/129/guest')
        .map((entry) => entry.body),
    ).toEqual([{ token: OTHER }]);
  });

  test('the screen reused for another order never asks with the last order’s token', async () => {
    await saveGuestToken('128', TOKEN);
    serveApi({
      'POST /api/orders/128/guest': order(),
      'POST /api/orders/129/guest': order({ id: '129' }),
      '/api/settings': { whatsappConfirmation: false },
    });
    await renderWithProviders(<ConfirmationScreen />);
    expect(await screen.findByText('Thank you for your order · Order #128')).toBeOnTheScreen();
    mockParams.orderId = '129';
    await act(async () => {
      await redirectSystemPath({ path: `bdh://order-confirmation/129#t=${OTHER}`, initial: false });
    });
    expect(await screen.findByText('Thank you for your order · Order #129')).toBeOnTheScreen();
    const asked = servedRequests().filter((entry) => entry.url.pathname === '/api/orders/129/guest');
    expect(asked.map((entry) => entry.body)).toEqual([{ token: OTHER }]);
  });
});

describe('offline and refresh', () => {
  test('a customer’s order opened before shows offline from the copy saved on the phone; a guest’s is never saved', async () => {
    await saveSession({ token: 'customer-token', expiresAt: Math.floor(Date.now() / 1000) + 3600 });
    serveApi({ 'GET /api/orders/128': order({ guest: undefined }), '/api/settings': { whatsappConfirmation: false } });
    const first = await renderWithProviders(<ConfirmationScreen />);
    expect(await screen.findByText('Order confirmed!')).toBeOnTheScreen();
    // What the app writes to the phone (its own persist options), read back as at the next start.
    const saved = serializeCache({
      timestamp: Date.now(),
      buster: CACHE_SCHEMA_VERSION,
      clientState: dehydrate(first.client, persistOptions.dehydrateOptions),
    });
    await first.unmount();
    const restored = testQueryClient();
    hydrate(restored, deserializeCache(saved).clientState);
    await act(async () => onlineManager.setOnline(false));
    const before = servedRequests().length;
    await renderWithProviders(<ConfirmationScreen />, restored);
    expect(await screen.findByText('Order confirmed!')).toBeOnTheScreen();
    expect(screen.queryByTestId('offline-nothing')).toBeNull();
    expect(servedRequests()).toHaveLength(before);
    await act(async () => onlineManager.setOnline(true));
    await first.client.cancelQueries();

    // A guest's order (their name, phone and address) stays in memory only.
    __resetSessionForTests();
    (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
    await saveGuestToken('128', TOKEN);
    serveApi({ 'POST /api/orders/128/guest': order(), '/api/settings': { whatsappConfirmation: false } });
    const guest = await renderWithProviders(<ConfirmationScreen />);
    expect(await screen.findByText('Order confirmed!')).toBeOnTheScreen();
    const kept = dehydrate(guest.client, persistOptions.dehydrateOptions).queries.map((query) => query.queryKey[0]);
    expect(kept).not.toContain('order');
    expect(kept).not.toContain('my-order');
  });

  test('pull to refresh asks again; nothing to pull before the order can be asked for', async () => {
    serveApi({ 'POST /api/orders/128/guest': order(), '/api/settings': { whatsappConfirmation: false } });
    await renderWithProviders(<ConfirmationScreen />);
    expect(await screen.findByTestId('confirmation-login')).toBeOnTheScreen();
    expect(screen.getByTestId('confirmation-scroll').props.refreshControl).toBeUndefined();
    await act(async () => {
      await saveGuestToken('128', TOKEN);
      await redirectSystemPath({ path: `bdh://order-confirmation/128#t=${TOKEN}`, initial: false });
    });
    expect(await screen.findByText('Order confirmed!')).toBeOnTheScreen();
    const asked = () => servedRequests().filter((entry) => entry.url.pathname === '/api/orders/128/guest').length;
    expect(asked()).toBe(1);
    await act(async () => {
      screen.getByTestId('confirmation-scroll').props.refreshControl.props.onRefresh();
    });
    await waitFor(() => expect(asked()).toBe(2));
  });
});

// TEST_PLAN "Screen states": loading, a server error (the website's words for its order view) and offline.
describe('the order while loading, failing and offline', () => {
  const asked = () => servedRequests().filter((entry) => entry.url.pathname === '/api/orders/128/guest').length;

  test('the skeleton while the guest order is on its way, then the order', async () => {
    await saveGuestToken('128', TOKEN);
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    serveApi({
      'POST /api/orders/128/guest': async () => {
        await held;
        return order();
      },
      '/api/settings': { whatsappConfirmation: false },
    });
    try {
      await renderWithProviders(<ConfirmationScreen />);
      expect(await screen.findByTestId('confirmation-loading')).toBeOnTheScreen();
      expect(screen.queryByText('Order confirmed!')).toBeNull();
      await act(async () => answer());
      expect(await screen.findByText('Order confirmed!')).toBeOnTheScreen();
      expect(screen.queryByTestId('confirmation-loading')).toBeNull();
    } finally {
      answer();
    }
  });

  test("a 500 gives the website's message for its order view, with Try again, which shows the order", async () => {
    await saveGuestToken('128', TOKEN);
    let calls = 0;
    serveApi({
      'POST /api/orders/128/guest': () => (calls++ === 0 ? reply(500, { error: 'Internal Server Error' }) : order()),
      '/api/settings': { whatsappConfirmation: false },
    });
    await renderWithProviders(<ConfirmationScreen />);
    expect(await screen.findByText('Something went wrong on our end while trying to see this order. Please try again in a moment.')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Order confirmed!')).toBeOnTheScreen();
    expect(asked()).toBe(2);
  });

  test('offline with nothing saved: the offline words, and no request', async () => {
    await saveGuestToken('128', TOKEN);
    serveApi({ 'POST /api/orders/128/guest': order(), '/api/settings': { whatsappConfirmation: false } });
    await act(async () => onlineManager.setOnline(false));
    await renderWithProviders(<ConfirmationScreen />);
    expect(await screen.findByTestId('offline-nothing')).toBeOnTheScreen();
    expect(screen.queryByText('Order confirmed!')).toBeNull();
    expect(asked()).toBe(0);
  });
});

describe('what VoiceOver and TalkBack are told', () => {
  const said = watchAnnouncements();

  test('each Copy link is said; the WhatsApp note and the link’s advice are not', async () => {
    await saveGuestToken('128', TOKEN);
    serveApi({ 'POST /api/orders/128/guest': order(), '/api/settings': { whatsappConfirmation: true } });
    await renderWithProviders(<ConfirmationScreen />);
    await screen.findByText('Order confirmed!');
    await settleAnnouncements();
    expect(said()).toEqual([]);
    await userEvent.press(screen.getByRole('button', { name: 'Copy link' }));
    await waitFor(() => expect(said()).toEqual(['Link copied']));
    await userEvent.press(screen.getByRole('button', { name: 'Copy link' }));
    await waitFor(() => expect(said()).toEqual(['Link copied', 'Link copied']));
  });
});
