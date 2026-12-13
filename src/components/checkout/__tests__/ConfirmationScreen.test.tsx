import { screen, userEvent } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';

import { saveGuestToken, saveSession, __resetSessionForTests } from '@/auth/session';
import { ConfirmationScreen } from '@/components/checkout/ConfirmationScreen';
import { renderWithProviders, reply, serveApi, servedRequests } from '@/test/render';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ orderId: '128' }),
}));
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
});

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
  expect(screen.getByText('Sara Ahmed · 03001234567')).toBeOnTheScreen();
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
    'GET /api/orders/128': order({ guest: undefined, deliveryCharges: '0.0', deliveryChargePending: true, roundingAdjustment: undefined, total: 880 }),
    '/api/settings': { whatsappConfirmation: false },
  });
  await renderWithProviders(<ConfirmationScreen />);
  expect(await screen.findByText('Order confirmed!')).toBeOnTheScreen();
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
      shippingAddress: { name: 'Sara Ahmed', email: null, phone: '03001234567', address: null, city: null, zipCode: null },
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
  expect(screen.getByText('Sara Ahmed · 03001234567')).toBeOnTheScreen();
});
