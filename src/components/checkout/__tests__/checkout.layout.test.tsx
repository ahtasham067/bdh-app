// Checkout on small, normal and large phones and at every text size (src/test/layout.ts): "Pickup from
// shop" with the outlet and its hours, Delivery with its city, the city list, and the page as a whole.
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { ScrollView, View } from 'react-native';

import { __resetSessionForTests } from '@/auth/session';
import { addToCart } from '@/cart/cart';
import { CheckoutScreen } from '@/components/checkout/CheckoutScreen';
import { DeliveryChoice } from '@/components/checkout/DeliveryChoice';
import { DEFAULT_STORE_HOURS } from '@/lib/store-hours';
import { appStore } from '@/storage/kv';
import { HARD_HOURS, LONG } from '@/test/fixtures';
import { layoutOf, PHONES, problemsOnPhones, setPhone, type Box } from '@/test/layout';
import { renderWithProviders, serveApi, type Served } from '@/test/render';
import { space } from '@/theme/tokens';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

const PICKUP = {
  name: 'Outlet 1',
  area: 'Urdu Bazar',
  address: 'Bharawan Di Hatti, Urdu Bazar, Sahiwal, Punjab, Pakistan',
  mapsUrl: 'https://www.google.com/maps?q=30.66,73.10',
  note: 'We will call you when your order is ready to collect. Please bring your order number.',
};
const right = (box: Box) => box.x + box.width;
/** The chosen way's rim is half a dp thicker, and each edge lands on a whole pixel. */
const NEAR = 1.5;

const choice = (props: Partial<React.ComponentProps<typeof DeliveryChoice>>) => (
  <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg }}>
    <DeliveryChoice value="pickup" onChange={() => undefined} deliveryAvailable deliveryPrice="₨1,240.12" pickup={PICKUP} {...props}>
      <View />
    </DeliveryChoice>
  </ScrollView>
);

test.each([
  ['Pickup chosen, the shop’s hours', { hours: DEFAULT_STORE_HOURS }],
  ['Pickup chosen, the hardest hours an admin can set', { hours: HARD_HOURS }],
  ['Pickup from a shop with a long name and address', { hours: HARD_HOURS, pickup: { ...PICKUP, area: 'Pakpattan Bazar', address: LONG.address } }],
  ['Delivery chosen, priced', { value: 'delivery' as const }],
  ['no delivery: Pickup only', { deliveryAvailable: false }],
])('%s: nothing cut, overlapping, outside its card or too small to tap, on any phone', async (_, props) => {
  await render(choice(props));
  expect(await problemsOnPhones()).toEqual({});
});

test.each(PHONES)('$width dp, text × $fontScale: each way’s dot stands before its name, and “Free” ends its line at the card’s edge', async (phone) => {
  await setPhone(phone);
  await render(choice({ hours: DEFAULT_STORE_HOURS }));
  const boxes = await layoutOf(phone);
  const text = (name: string) => boxes.find((box) => box.kind === 'text' && box.name === name)!;
  const ways = boxes.filter((box) => box.kind === 'control' && /^(Delivery|Pickup from shop)/.test(box.name));
  expect(ways).toHaveLength(2);
  const [delivery, pickup] = ways;
  // Both as wide, their words from the same line on.
  expect(Math.abs(delivery.x - pickup.x)).toBeLessThanOrEqual(NEAR);
  expect(Math.abs(right(delivery) - right(pickup))).toBeLessThanOrEqual(NEAR);
  const names = [text('Delivery'), text('Pickup from shop')];
  expect(Math.abs(names[0].x - names[1].x)).toBeLessThanOrEqual(NEAR);
  names.forEach((name, index) => expect(name.x - ways[index].x).toBeGreaterThanOrEqual(22));
  const free = text('Free');
  expect(Math.abs(right(free) - right(text('₨1,240.12')))).toBeLessThanOrEqual(NEAR);
  expect(right(free)).toBeLessThan(right(pickup));
});

const line = {
  productId: 7,
  title: LONG.product,
  name: LONG.product,
  unitPrice: 1200,
  originalPrice: 1500,
  quantity: 12,
  available: null,
  problems: [],
  priceChanged: false,
};
const bill = { ok: true, lines: [line], subtotal: 14400, freeDeliveryThreshold: 40000, minimumOrderAmount: 0 };
const quote = (_url: URL, request: Served) => {
  const { city, deliveryType } = request.body as { city?: string; deliveryType?: string };
  if (deliveryType === 'pickup')
    return {
      ...bill,
      deliveryType,
      deliveryCharges: 0,
      roundingAdjustment: 0,
      total: 14400,
      delivery: { status: 'pickup', city: null, free: false, message: null },
    };
  if (city)
    return {
      ...bill,
      deliveryType: 'delivery',
      deliveryCharges: 1240.12,
      roundingAdjustment: -0.12,
      total: 15640,
      delivery: { status: 'priced', city, free: false, message: null },
    };
  return {
    ...bill,
    deliveryType: 'delivery',
    deliveryCharges: null,
    roundingAdjustment: null,
    total: null,
    delivery: { status: 'needs_city', city: null, free: false, message: 'Please choose your city from the list, so we can work out the delivery charge.' },
  };
};

describe('the page', () => {
  beforeEach(async () => {
    (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
    __resetSessionForTests();
    appStore.remove('cart');
    await act(async () => addToCart({ id: 7, product_id: 7, name: LONG.product, price: '1200' }, 12));
    const onlinePayments = {
      enabled: true,
      provider: 'payfast',
      mode: 'sandbox',
      methods: ['payfast_card', 'payfast_easypaisa', 'payfast_jazzcash'],
      timeoutMinutes: 30,
    };
    serveApi({
      '/api/settings': {
        freeDeliveryThreshold: 40000,
        minimumOrderAmount: 0,
        pickup: PICKUP,
        whatsappConfirmation: true,
        storeHours: HARD_HOURS,
        onlinePayments,
      },
      '/api/app/config': { flags: { onlinePayments: true } },
      '/api/ordering': { open: true, message: null, today: '2026-12-02', todayLabel: 'Wed 2 Dec', options: [] },
      '/api/cities': { cities: [{ name: 'Dera Ghazi Khan' }, { name: 'Lahore' }, { name: LONG.city }, { name: 'Toba Tek Singh' }] },
      'POST /api/cart/quote': quote,
    });
    await renderWithProviders(<CheckoutScreen />);
    await screen.findByLabelText('Delivery charges, Choose your city');
  });

  test('delivery, with every field’s message, then the city list, then the priced bill', async () => {
    await userEvent.press(screen.getByRole('button', { name: 'Place order' }));
    expect(screen.getByText('Please choose your city from the list.')).toBeOnTheScreen();
    expect(await problemsOnPhones()).toEqual({});
    await userEvent.press(screen.getByRole('button', { name: /^City, required/ }));
    expect(await problemsOnPhones()).toEqual({});
    await userEvent.press(screen.getByRole('radio', { name: LONG.city }));
    await screen.findByLabelText('Delivery charges, ₨1,240.12');
    expect(await problemsOnPhones()).toEqual({});
  }, 30_000);

  test('pickup', async () => {
    await userEvent.press(screen.getByRole('radio', { name: 'Pickup from shop' }));
    await screen.findByLabelText('Delivery charges, Pickup from shop, Free');
    expect(await problemsOnPhones()).toEqual({});
  }, 30_000);
});
