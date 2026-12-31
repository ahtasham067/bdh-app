// My orders, an order, its confirmation and its payment on small, normal and large phones and at every
// text size (src/test/layout.ts).
import { act, screen } from '@testing-library/react-native';

import { saveGuestToken, saveSession, __resetSessionForTests } from '@/auth/session';
import { ConfirmationScreen } from '@/components/checkout/ConfirmationScreen';
import { OrderDetailsScreen } from '@/components/orders/OrderDetailsScreen';
import { OrdersScreen } from '@/components/orders/OrdersScreen';
import { PaymentScreen } from '@/components/payment/PaymentScreen';
import { PENDING_KEY } from '@/payments/pending';
import { __resetStartsForTests } from '@/payments/start';
import { appStore } from '@/storage/kv';
import { LONG } from '@/test/fixtures';
import { layoutOf, problemsOnPhones, setPhone } from '@/test/layout';
import { renderWithProviders, serveApi } from '@/test/render';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: '128', orderId: '128' }),
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn(), openBrowserAsync: jest.fn() }));

const order = (id: number, overrides: Record<string, unknown> = {}) => ({
  id,
  userPhoneNumber: '0300 1234567',
  items: [
    { id: 4, name: LONG.product, price: 1200, image: null, quantity: 12 },
    { id: 7, name: 'Red Notebook', price: 120, image: null, quantity: 1 },
  ],
  shippingAddress: {
    name: LONG.person,
    email: 'muhammad.abdullah.siddiqui@example.com',
    phone: '0300 1234567',
    address: LONG.address,
    city: LONG.city,
    zipCode: null,
  },
  paymentMethod: 'cod',
  deliveryType: 'delivery',
  deliverySlot: 'Normal delivery (within 7 days)',
  instructions: 'Please call before coming. The gate is on the side street, next to the bakery.',
  subtotal: 14520,
  deliveryCharges: 1240.12,
  roundingAdjustment: -0.12,
  total: 15760,
  status: 'pending',
  createdAt: '2026-11-19T10:00:00Z',
  ...overrides,
});
const shipment = {
  courier: 'Leopards Courier',
  trackingNumber: 'LE123456789',
  status: 'Out for delivery',
  updatedAt: '2026-11-21T05:20:00Z',
  events: [
    { status: 'Booked', at: '2026-11-20T09:40:00Z' },
    { status: 'Arrived at the destination city', at: '2026-11-21T05:20:00Z' },
  ],
};
const PICKUP = {
  name: 'Outlet 1',
  area: 'Urdu Bazar',
  address: 'Bharawan Di Hatti, Urdu Bazar, Sahiwal, Punjab, Pakistan',
  mapsUrl: 'https://www.google.com/maps?q=1,2',
  note: 'We will call you when your order is ready to collect.',
};

const signIn = () => saveSession({ token: 'access-token', refreshToken: 'refresh-token', expiresAt: Math.floor(Date.now() / 1000) + 3600 });

beforeEach(() => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  __resetSessionForTests();
  __resetStartsForTests();
  appStore.remove(PENDING_KEY);
});

test('My orders: every status, a parcel, a charge to come, an online payment', async () => {
  await signIn();
  const orders = [
    order(128),
    order(121, { status: 'on_the_way', shipment }),
    order(117, { status: 'approved', deliveryChargePending: true, deliveryCharges: 0, total: 14520 }),
    order(110, { paymentMethod: 'payfast_easypaisa', paymentStatus: 'pending_payment' }),
    order(109, { status: 'delivered', deliveryType: 'pickup', deliveryCharges: 0, total: 14520 }),
    order(101, { status: 'cancelled' }),
  ];
  serveApi({ 'GET /api/orders': { orders, pagination: { currentPage: 1, totalPages: 2, totalCount: 16, perPage: 10 } } });
  await renderWithProviders(<OrdersScreen />);
  await screen.findByTestId('order-101');
  expect(await problemsOnPhones()).toEqual({});
}, 40_000);

test.each([
  ['with its parcel', order(128, { status: 'on_the_way', shipment })],
  ['to pay for', order(128, { paymentMethod: 'payfast_easypaisa', paymentStatus: 'pending_payment' })],
  ['for pickup', order(128, { deliveryType: 'pickup', deliveryCharges: 0, pickup: PICKUP })],
])(
  'an order %s',
  async (_, details) => {
    await signIn();
    serveApi({ 'GET /api/orders/128': details, '/api/settings': { whatsappConfirmation: true, pickup: PICKUP } });
    await renderWithProviders(<OrderDetailsScreen />);
    await screen.findByText(LONG.product);
    expect(await problemsOnPhones()).toEqual({});
  },
  40_000,
);

test.each([360, 412])('%d dp, usual text: a parcel’s times stand beside its events, as in the design', async (width) => {
  await signIn();
  serveApi({ 'GET /api/orders/128': order(128, { status: 'on_the_way', shipment }), '/api/settings': {} });
  await setPhone({ width, fontScale: 1 });
  await renderWithProviders(<OrderDetailsScreen />);
  await screen.findByText(LONG.product);
  const boxes = await layoutOf({ width, fontScale: 1 });
  const middle = (name: string | RegExp) => {
    const box = boxes.find((entry) => entry.kind === 'text' && (typeof name === 'string' ? entry.name === name : name.test(entry.name)))!;
    return box.y + box.height / 2;
  };
  expect(middle(/^20 Nov 2026, /)).toBeCloseTo(middle('Booked'), 0);
  expect(middle(/^21 Nov 2026, /)).toBeCloseTo(middle('Arrived at the destination city'), 0);
});

test('the confirmation of a guest’s order', async () => {
  await saveGuestToken('128', 'g'.repeat(43));
  serveApi({ 'POST /api/orders/128/guest': order(128, { guest: true, deliveryChargePending: true }), '/api/settings': { whatsappConfirmation: true } });
  await renderWithProviders(<ConfirmationScreen />);
  await screen.findByText('Order confirmed!');
  expect(await problemsOnPhones()).toEqual({});
}, 40_000);

test.each([
  ['Pay for your order', { paymentStatus: 'pending_payment', lastAttempt: null }],
  ['Payment not completed', { paymentStatus: 'pending_payment', lastAttempt: { status: 'failed' } }],
  ['Payment received', { paymentStatus: 'paid', canRetry: false, lastAttempt: { status: 'paid' } }],
  ['Payment expired', { paymentStatus: 'expired', canRetry: false, lastAttempt: null }],
])(
  'payment: %s',
  async (title, state) => {
    await saveGuestToken('128', 'g'.repeat(43));
    serveApi({
      'POST /api/payments/status': {
        orderId: '128',
        paymentMethod: 'payfast_easypaisa',
        total: 15760,
        expiresAt: null,
        canRetry: true,
        processing: false,
        ...state,
      },
    });
    await renderWithProviders(<PaymentScreen />);
    await screen.findByText(title);
    await act(async () => {});
    expect(await problemsOnPhones()).toEqual({});
  },
  30_000,
);
