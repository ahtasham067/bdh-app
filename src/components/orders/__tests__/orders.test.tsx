import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';

import { saveSession, __resetSessionForTests } from '@/auth/session';
import { OrderDetailsScreen } from '@/components/orders/OrderDetailsScreen';
import { orderMeta, OrdersScreen } from '@/components/orders/OrdersScreen';
import { orderOf } from '@/api/checkout';
import { nextSteps } from '@/components/orders/OrderView';
import { startRequested, __resetStartsForTests } from '@/payments/start';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';
import { renderWithProviders, reply, serveApi, servedRequests } from '@/test/render';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('@/navigation/links', () => ({ ...jest.requireActual('@/navigation/links'), openSitePage: jest.fn(async () => {}) }));
const { router } = jest.requireMock('expo-router') as { router: Record<'push' | 'navigate' | 'replace', jest.Mock> };
const { openSitePage } = jest.requireMock('@/navigation/links') as { openSitePage: jest.Mock };

const tokens = { token: 'access-token', refreshToken: 'refresh-token', expiresAt: Math.floor(Date.now() / 1000) + 3600 };

const order = (id: number, overrides: Record<string, unknown> = {}) => ({
  id,
  userPhoneNumber: '0300 1234567',
  items: [
    { id: 4, name: 'Geometry Box', price: 100, image: null, quantity: 4 },
    { id: 7, name: 'Red Notebook', price: 120, image: null, quantity: 1 },
  ],
  shippingAddress: { name: 'Ali Raza', email: 'ali@example.com', phone: '0300 1234567', address: 'House 12, Street 4', city: 'Lahore', zipCode: null },
  paymentMethod: 'cod',
  deliveryType: 'delivery',
  deliverySlot: 'Normal delivery (within 7 days)',
  subtotal: 520,
  deliveryCharges: 150,
  total: 670,
  status: 'pending',
  createdAt: '2026-11-19T10:00:00Z',
  ...overrides,
});

const parcel = {
  courier: 'Leopards Courier',
  trackingNumber: 'LE123456789',
  status: 'In transit',
  updatedAt: '2026-11-21T05:20:00Z',
  events: [
    { status: 'Booked', at: '2026-11-20T09:40:00Z' },
    { status: 'In transit', at: '2026-11-21T05:20:00Z' },
  ],
};

const list = (orders: unknown[], currentPage = 1, totalPages = 1) => ({
  orders,
  pagination: { currentPage, totalPages, totalCount: orders.length, perPage: 10 },
});

beforeEach(async () => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  __resetSessionForTests();
  await saveSession(tokens);
  mockParams = {};
  (['push', 'navigate', 'replace'] as const).forEach((name) => router[name].mockReset());
  openSitePage.mockClear();
});

afterEach(async () => {
  await act(async () => onlineManager.setOnline(true));
});

describe('My orders', () => {
  test('each order: its pill, the day, items, payment and phone, the charge to come, the parcel with Track', async () => {
    serveApi({
      'GET /api/orders': list([
        order(128),
        order(121, { status: 'on_the_way', shipment: parcel }),
        order(117, { status: 'approved', deliveryChargePending: true, deliveryCharges: 0, total: 520 }),
        order(109, { status: 'delivered', deliveryType: 'pickup', deliveryCharges: 0, total: 520 }),
        order(101, { status: 'cancelled' }),
      ]),
    });
    await renderWithProviders(<OrdersScreen />);
    const first = await screen.findByTestId('order-128');
    expect(within(first).getByText('Order #128')).toBeOnTheScreen();
    expect(within(first).getByText('Pending')).toBeOnTheScreen();
    expect(within(first).getByText('19 Nov 2026 · 2 items · COD · 0300 1234567')).toBeOnTheScreen();
    expect(within(first).getByLabelText('Total, ₨670')).toBeOnTheScreen();
    const asked = servedRequests()[0];
    expect(asked.url.search).toBe('?page=1&perPage=10');
    expect(asked.headers.get('Authorization')).toBe('Bearer access-token');

    const onTheWay = screen.getByTestId('order-121');
    expect(within(onTheWay).getByText('On the way')).toBeOnTheScreen();
    expect(within(onTheWay).getByText(/Leopards Courier · CN LE123456789 · In transit/)).toBeOnTheScreen();
    await userEvent.press(within(onTheWay).getByRole('link', { name: 'Track' }));
    expect(openSitePage).toHaveBeenCalledWith('/track?cn=LE123456789');

    const approved = screen.getByTestId('order-117');
    expect(within(approved).getByText('Approved')).toBeOnTheScreen();
    expect(within(approved).getByText('+ delivery, to be confirmed by the shop')).toBeOnTheScreen();

    const pickup = screen.getByTestId('order-109');
    expect(within(pickup).getByText('Delivered')).toBeOnTheScreen();
    expect(within(pickup).getByText('Pickup')).toBeOnTheScreen();
    expect(within(screen.getByTestId('order-101')).getByText('Payment expired')).toBeOnTheScreen();

    await userEvent.press(within(onTheWay).getByRole('button', { name: 'View details of order 121' }));
    expect(router.push).toHaveBeenCalledWith('/orders/121');
  });

  test('Show more orders loads the next 10', async () => {
    serveApi({
      'GET /api/orders': (url: URL) => (url.searchParams.get('page') === '2' ? list([order(99)], 2, 2) : list([order(128), order(121)], 1, 2)),
    });
    await renderWithProviders(<OrdersScreen />);
    await screen.findByTestId('order-128');
    expect(screen.queryByTestId('order-99')).toBeNull();
    await userEvent.press(screen.getByRole('button', { name: 'Show more orders' }));
    expect(await screen.findByTestId('order-99')).toBeOnTheScreen();
    expect(servedRequests()[1].url.search).toBe('?page=2&perPage=10');
    expect(screen.queryByRole('button', { name: 'Show more orders' })).toBeNull();
  });

  test('pull to refresh asks again; Show more orders waits for it', async () => {
    let hold: Promise<void> | null = null;
    let release = () => {};
    serveApi({
      'GET /api/orders': async (url: URL) => {
        if (hold) await hold;
        return url.searchParams.get('page') === '2' ? list([order(99)], 2, 2) : list([order(128), order(121)], 1, 2);
      },
    });
    const { client } = await renderWithProviders(<OrdersScreen />);
    await screen.findByTestId('order-128');
    expect(servedRequests()).toHaveLength(1);
    // A refetch the app does by itself (a push about an order): no spinner, nobody pulled.
    hold = new Promise<void>((resolve) => (release = resolve));
    await act(async () => {
      void client.invalidateQueries({ queryKey: ['orders'] });
    });
    expect(servedRequests()).toHaveLength(2);
    expect(screen.getByTestId('orders-list').props.refreshControl.props.refreshing).toBe(false);
    await act(async () => release());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Show more orders' })).toBeEnabled());
    hold = new Promise<void>((resolve) => (release = resolve));
    await act(async () => {
      screen.getByTestId('orders-list').props.refreshControl.props.onRefresh();
    });
    expect(servedRequests()).toHaveLength(3);
    expect(screen.getByTestId('orders-list').props.refreshControl.props.refreshing).toBe(true);
    expect(screen.getByRole('button', { name: 'Show more orders' })).toBeDisabled();
    hold = null;
    await act(async () => release());
    await waitFor(() => expect(screen.getByTestId('orders-list').props.refreshControl.props.refreshing).toBe(false));
    expect(screen.getByRole('button', { name: 'Show more orders' })).toBeEnabled();
  });

  test('no orders yet: Start shopping', async () => {
    serveApi({ 'GET /api/orders': list([]) });
    await renderWithProviders(<OrdersScreen />);
    expect(await screen.findByText('No orders yet')).toBeOnTheScreen();
    expect(screen.getByText('Start shopping to place your first order')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Start shopping' }));
    expect(router.navigate).toHaveBeenCalledWith('/products');
  });

  test('loading, then a failure with Try again', async () => {
    let calls = 0;
    // The first answer waits until the loading state has been seen (it could otherwise come first).
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    serveApi({
      'GET /api/orders': async () => {
        calls += 1;
        if (calls > 1) return list([order(128)]);
        await held;
        return reply(500, { message: 'Internal Server Error' });
      },
    });
    await renderWithProviders(<OrdersScreen />);
    expect(screen.getByTestId('orders-loading')).toBeOnTheScreen();
    release();
    expect(await screen.findByText('Something went wrong on our end while trying to load your orders. Please try again in a moment.')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('order-128')).toBeOnTheScreen();
  });

  test('offline with nothing saved, and logged out', async () => {
    serveApi({});
    await act(async () => onlineManager.setOnline(false));
    await renderWithProviders(<OrdersScreen />);
    expect(screen.getByTestId('offline-nothing')).toBeOnTheScreen();
    await act(async () => onlineManager.setOnline(true));

    const { clearSession } = jest.requireActual('@/auth/session') as typeof import('@/auth/session');
    await clearSession();
    await renderWithProviders(<OrdersScreen />);
    expect(router.replace).toHaveBeenCalledWith('/login?redirect=%2Forders');
  });

  test('the meta line for an online payment and a single item', () => {
    expect(
      orderMeta(orderOf(order(5, { paymentMethod: 'payfast_card', items: [{ id: 1, name: 'Pen', price: 10, quantity: 1 }], userPhoneNumber: null }))),
    ).toBe('19 Nov 2026 · 1 item · Card / bank account (PayFast) · 0300 1234567');
  });
});

describe('Order details', () => {
  test('opened by a push while logged out: Log in first, then back to this order', async () => {
    const { clearSession } = jest.requireActual('@/auth/session') as typeof import('@/auth/session');
    await clearSession();
    mockParams = { id: '121' };
    serveApi({});
    await renderWithProviders(<OrderDetailsScreen />);
    expect(router.replace).toHaveBeenCalledWith('/login?redirect=%2Forders%2F121');
    // Nothing to pull: a refetch would ask without a session.
    expect(screen.getByTestId('order-details-scroll').props.refreshControl).toBeUndefined();
  });

  test('a delivery order with its parcel: Copy, the events, Track your parcel and Track your order', async () => {
    mockParams = { id: '121' };
    serveApi({ 'GET /api/orders/121': order(121, { status: 'on_the_way', shipment: parcel }), '/api/settings': {} });
    await renderWithProviders(<OrderDetailsScreen />);
    expect(await screen.findByText('Thank you for your order')).toBeOnTheScreen();
    expect(screen.getByText('Order #121 · 19 Nov 2026')).toBeOnTheScreen();
    expect(screen.getByLabelText('Order status: On the way')).toBeOnTheScreen();
    // The address card as the website's: name, "address, city", the account's phone, the email.
    expect(screen.getByTestId('order-address')).toHaveTextContent('Ali RazaHouse 12, Street 4, LahorePhone: 0300 1234567Email: ali@example.com', {
      exact: true,
    });
    const card = screen.getByTestId('parcel');
    expect(within(card).getByText(/Sent with/)).toHaveTextContent('Sent with Leopards Courier. Consignment number LE123456789. Copy');
    expect(within(card).getByText('Booked')).toBeOnTheScreen();
    expect(within(card).getByText('21 Nov 2026, 10:20 am')).toBeOnTheScreen();
    await userEvent.press(within(card).getByRole('button', { name: 'Copy the consignment number' }));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('LE123456789');
    expect(await screen.findByText('Consignment number copied')).toBeOnTheScreen();
    await userEvent.press(within(card).getByRole('link', { name: 'Track your parcel' }));
    expect(openSitePage).toHaveBeenLastCalledWith('/track?cn=LE123456789');
    await userEvent.press(screen.getByRole('button', { name: 'Track your order' }));
    expect(openSitePage).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/WhatsApp message/)).toBeNull();
    await userEvent.press(screen.getByRole('button', { name: 'View my orders' }));
    expect(router.navigate).toHaveBeenCalledWith('/orders');
  });

  test('a pickup order: no parcel and no Track your order; a new delivery order tracks by the page', async () => {
    mockParams = { id: '109' };
    serveApi({
      'GET /api/orders/109': order(109, { deliveryType: 'pickup', deliverySlot: 'Pickup from shop', deliveryCharges: 0, total: 520 }),
      '/api/settings': {},
    });
    await renderWithProviders(<OrderDetailsScreen />);
    expect(await screen.findByText('Thank you for your order')).toBeOnTheScreen();
    expect(screen.queryByTestId('parcel')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Track your order' })).toBeNull();
    expect(screen.getByLabelText('Delivery charges, Free (pickup)')).toBeOnTheScreen();
    // A pickup shows no address line.
    expect(screen.getByTestId('order-address')).toHaveTextContent('Ali RazaPhone: 0300 1234567Email: ali@example.com', { exact: true });

    mockParams = { id: '128' };
    serveApi({ 'GET /api/orders/128': order(128), '/api/settings': {} });
    await renderWithProviders(<OrderDetailsScreen />);
    await userEvent.press(await screen.findByRole('button', { name: 'Track your order' }));
    expect(openSitePage).toHaveBeenCalledWith('/track');
  });

  test('a guest order’s phone from its address; the instructions in their own card; pull to refresh', async () => {
    mockParams = { id: '130' };
    serveApi({
      'GET /api/orders/130': order(130, {
        guest: true,
        shippingAddress: { name: 'Sara Ahmed', email: null, phone: '0301 7654321', address: 'House 9', city: 'Sahiwal', zipCode: '57000' },
        instructions: 'Ring twice.\nLeave it at the gate.',
      }),
      '/api/settings': {},
    });
    await renderWithProviders(<OrderDetailsScreen />);
    expect(await screen.findByText('Thank you for your order')).toBeOnTheScreen();
    expect(screen.getByTestId('order-address')).toHaveTextContent('Sara AhmedHouse 9, Sahiwal 57000Phone: 0301 7654321', { exact: true });
    const card = screen.getByTestId('order-instructions');
    expect(within(card).getByRole('header', { name: 'Your order instructions' })).toBeOnTheScreen();
    expect(within(card).getByText('Ring twice.\nLeave it at the gate.')).toBeOnTheScreen();
    const asked = () => servedRequests().filter((entry) => entry.url.pathname === '/api/orders/130').length;
    expect(asked()).toBe(1);
    await act(async () => {
      screen.getByTestId('order-details-scroll').props.refreshControl.props.onRefresh();
    });
    await waitFor(() => expect(asked()).toBe(2));
  });

  test('an order that isn’t theirs or isn’t there', async () => {
    mockParams = { id: '7' };
    serveApi({ 'GET /api/orders/7': reply(404, { message: 'Order not found' }), '/api/settings': {} });
    await renderWithProviders(<OrderDetailsScreen />);
    expect(await screen.findByText('Order not found')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Back to shopping' }));
    expect(router.navigate).toHaveBeenCalledWith('/products');
  });

  test("a 500 gives the website's message for its order view, with Try again, which shows the order", async () => {
    mockParams = { id: '121' };
    let calls = 0;
    serveApi({ 'GET /api/orders/121': () => (calls++ === 0 ? reply(500, { message: 'Internal Server Error' }) : order(121)), '/api/settings': {} });
    await renderWithProviders(<OrderDetailsScreen />);
    expect(await screen.findByText('Something went wrong on our end while trying to see this order. Please try again in a moment.')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Thank you for your order')).toBeOnTheScreen();
    expect(servedRequests().filter((entry) => entry.url.pathname === '/api/orders/121')).toHaveLength(2);
  });
});

describe('what VoiceOver and TalkBack are told', () => {
  const said = watchAnnouncements();

  test('each copy of the consignment number is said; the order’s own notes are not; no live region', async () => {
    mockParams = { id: '121' };
    serveApi({ 'GET /api/orders/121': order(121, { status: 'on_the_way', shipment: parcel }), '/api/settings': {} });
    await renderWithProviders(<OrderDetailsScreen />);
    await screen.findByText('Thank you for your order');
    await settleAnnouncements();
    expect(said()).toEqual([]);
    const copy = () => userEvent.press(within(screen.getByTestId('parcel')).getByRole('button', { name: 'Copy the consignment number' }));
    await copy();
    await waitFor(() => expect(said()).toEqual(['Consignment number copied']));
    await copy();
    await waitFor(() => expect(said()).toEqual(['Consignment number copied', 'Consignment number copied']));
    expect(screen.root!.queryAll((node) => typeof node.type === 'string' && node.props.accessibilityLiveRegion != null)).toEqual([]);
  });
});

describe('orders paid online', () => {
  const paidWith = (paymentStatus: string, overrides: Record<string, unknown> = {}) =>
    order(128, { paymentMethod: 'payfast_easypaisa', paymentStatus, ...overrides });
  beforeEach(() => __resetStartsForTests());

  test('My orders: the payment beside the status; an order that wasn’t paid says what became of it', async () => {
    serveApi({
      '/api/orders': list([
        paidWith('pending_payment', { id: 1 }),
        paidWith('paid', { id: 2, status: 'approved' }),
        paidWith('expired', { id: 3, status: 'cancelled' }),
        paidWith('failed', { id: 4, status: 'cancelled' }),
        paidWith('cancelled', { id: 5, status: 'cancelled' }),
        order(6),
      ]),
    });
    await renderWithProviders(<OrdersScreen />);
    const pills = async (id: number) =>
      within(await screen.findByTestId(`order-${id}`))
        .getAllByLabelText(/^(Order status|Payment): /)
        .map((pill) => pill.props.accessibilityLabel as string);
    expect(await pills(1)).toEqual(['Order status: Pending', 'Payment: Awaiting payment']);
    expect(await pills(2)).toEqual(['Order status: Approved', 'Payment: Paid']);
    expect(await pills(3)).toEqual(['Order status: Payment expired']);
    expect(await pills(4)).toEqual(['Order status: Payment failed']);
    expect(await pills(5)).toEqual(['Order status: Payment cancelled']);
    expect(await pills(6)).toEqual(['Order status: Pending']);
    expect(within(screen.getByTestId('order-2')).getByText(/Easypaisa \(PayFast\)/)).toBeOnTheScreen();
  });

  test('Order details: awaiting payment, Pay now opens the Payment screen and asks it to start', async () => {
    mockParams = { id: '128' };
    serveApi({ '/api/orders/128': paidWith('pending_payment') });
    await renderWithProviders(<OrderDetailsScreen />);
    expect(await screen.findByText('Order awaiting payment')).toBeOnTheScreen();
    expect(screen.getByText('Pay online to confirm it: the order is held for you for a short while.')).toBeOnTheScreen();
    expect(screen.getByText('Pay online to confirm the order')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Pay ₨670 now' }));
    expect(router.push).toHaveBeenCalledWith('/payment/128');
    expect(startRequested('128')).toBe(true);
  });

  test('Order details: released, nothing to pay and nothing next; paid, nothing to pay on delivery', async () => {
    mockParams = { id: '128' };
    serveApi({ '/api/orders/128': paidWith('expired', { status: 'cancelled' }) });
    const { unmount } = await renderWithProviders(<OrderDetailsScreen />);
    expect(await screen.findByText('Order cancelled')).toBeOnTheScreen();
    expect(screen.getByText('It was not paid online in time, so nothing was charged.')).toBeOnTheScreen();
    expect(screen.queryByText('What happens next?')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Pay / })).toBeNull();
    await unmount();
    serveApi({ '/api/orders/128': paidWith('paid', { status: 'approved' }) });
    await renderWithProviders(<OrderDetailsScreen />);
    expect(await screen.findByText('Your payment was received online: nothing to pay on delivery')).toBeOnTheScreen();
    expect(screen.getByLabelText('Payment: Paid')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Pay / })).toBeNull();
  });

  test('what happens next for a pickup order', () => {
    const pickup = { deliveryType: 'pickup', paymentMethod: 'cod' };
    expect(nextSteps(pickup).slice(1)).toEqual([
      'Our team will prepare your order for pickup',
      'We will call you when it is ready to collect from the shop',
      'Pay at the shop when you collect your order',
    ]);
    expect(nextSteps({ ...pickup, paymentStatus: 'paid' }).at(-1)).toBe('Your payment was received online: nothing to pay when you collect it');
  });
});
