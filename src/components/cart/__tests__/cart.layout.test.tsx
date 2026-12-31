// The cart, its bill and the wishlist on small, normal and large phones and at every text size
// (src/test/layout.ts).
import { act, render, screen } from '@testing-library/react-native';
import { ScrollView } from 'react-native';

import { addToCart } from '@/cart/cart';
import { BillRows } from '@/components/cart/BillRows';
import { CartScreen } from '@/components/cart/CartScreen';
import { WishlistScreen } from '@/components/wishlist/WishlistScreen';
import { appStore } from '@/storage/kv';
import { geometryBox, LONG, LONG_NAMES, notebook, sketchPad } from '@/test/fixtures';
import { layoutOf, PHONES, problemsOnPhones, setPhone } from '@/test/layout';
import { renderWithProviders, serveApi } from '@/test/render';
import { space } from '@/theme/tokens';
import { addToWishlist } from '@/wishlist/wishlist';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

const quoted = (productId: number, title: string, unitPrice: number, quantity: number, extra: Record<string, unknown> = {}) => ({
  productId,
  title,
  name: title,
  purchase: 'single',
  unitPrice,
  originalPrice: unitPrice,
  quantity,
  available: null,
  problems: [],
  priceChanged: false,
  ...extra,
});

beforeEach(() => {
  appStore.remove('cart');
  appStore.remove('wishlist');
});

test.each([
  ['before a city is chosen', { delivery: 'Choose your city', total: 14400, plusDelivery: true }],
  ['priced, with the rounding', { delivery: '₨1,240.12', deliveryNote: 'Mandi Bahauddin', roundingAdjustment: -0.12, total: 15640 }],
  ['the shop to confirm the charge', { delivery: 'To be confirmed by the shop', total: 14400, plusDelivery: true }],
])('the bill %s: every amount whole and at the end of its line, on any phone', async (_, props) => {
  await render(
    <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg }}>
      <BillRows subtotal={14400} {...props} />
    </ScrollView>,
  );
  expect(await problemsOnPhones()).toEqual({});
  for (const phone of PHONES) {
    await setPhone(phone);
    const ends = (await layoutOf(phone)).filter((box) => box.kind === 'text' && /^(−?₨|Choose|To be)/.test(box.name)).map((box) => box.x + box.width);
    for (const end of ends) expect(Math.abs(end - ends[0])).toBeLessThanOrEqual(1);
  }
});

test('the cart: long names, a line that needs attention, the minimum order', async () => {
  await act(async () => {
    addToCart({ id: 4, product_id: 4, name: LONG.product, price: '1200' }, 12);
    addToCart({ id: 7, product_id: 7, name: 'Red Notebook', price: '120' }, 4);
  });
  const problem = 'Only 3 pieces of "Red Notebook" are available.';
  serveApi({
    'POST /api/cart/quote': {
      ok: false,
      lines: [quoted(4, LONG.product, 1200, 12, { originalPrice: 1500 }), quoted(7, 'Red Notebook', 120, 4, { available: 3, problems: [problem] })],
      subtotal: 14880,
      deliveryCharges: null,
      roundingAdjustment: null,
      total: null,
      deliveryType: 'delivery',
      delivery: { status: 'needs_city', city: null, free: false, message: 'Please choose your city from the list, so we can work out the delivery charge.' },
      freeDeliveryThreshold: 20000,
      minimumOrderAmount: 15000,
    },
    '/api/ordering': { open: true, message: null, today: '2026-11-23', todayLabel: 'Today', options: [] },
  });
  await renderWithProviders(<CartScreen />);
  await screen.findByText(problem);
  expect(screen.getByText('Minimum order ₨15,000')).toBeOnTheScreen();
  expect(await problemsOnPhones()).toEqual({});
}, 30_000);

test('an empty cart and an empty wishlist: their words and button in the middle', async () => {
  serveApi({ '/api/ordering': { open: true, message: null, today: '2026-11-23', todayLabel: 'Today', options: [] } });
  for (const [ui, name] of [
    [<CartScreen key="cart" />, 'Continue shopping'],
    [<WishlistScreen key="wishlist" />, 'Back to shopping'],
  ] as const) {
    const { unmount } = await renderWithProviders(ui);
    expect(await problemsOnPhones()).toEqual({});
    for (const phone of PHONES) {
      await setPhone(phone);
      const button = (await layoutOf(phone)).find((box) => box.kind === 'control' && box.name === name)!;
      expect(Math.abs(button.x + button.width / 2 - phone.width / 2)).toBeLessThanOrEqual(1);
    }
    await unmount();
  }
}, 30_000);

test('the wishlist: on sale, sold out, and one no longer sold', async () => {
  addToWishlist({ id: 31, name: 'Water Colour Box', slug: 'water-colour-box' });
  addToWishlist(sketchPad);
  addToWishlist({ ...geometryBox, name: LONG.product });
  addToWishlist(notebook);
  serveApi({ '/api/products': { products: [notebook, sketchPad, { ...geometryBox, name: LONG.product }] } });
  await renderWithProviders(<WishlistScreen />);
  await screen.findByText('No longer available');
  expect(await problemsOnPhones(LONG_NAMES)).toEqual({});
}, 30_000);
