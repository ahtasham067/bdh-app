import { act, screen, userEvent } from '@testing-library/react-native';

import { BrandStrip, phoneStrip } from '@/components/home/BrandStrip';
import { CategoryTiles } from '@/components/home/CategoryTiles';
import { ClosureDialog } from '@/components/home/ClosureDialog';
import { showcaseOf } from '@/components/home/HeroBanner';
import { trustItems } from '@/components/home/TrustRow';
import type { BrandSummary } from '@/lib/brands';
import { appStore } from '@/storage/kv';
import { geometryBox, notebook, pencil } from '@/test/fixtures';
import { renderWithProviders, serveApi } from '@/test/render';

import HomeScreen from '../../../../app/(tabs)/(home)/index';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), canGoBack: () => false, replace: jest.fn() } }));
const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };

const brands = (count: number): BrandSummary[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `Brand ${i + 1}`,
    slug: `brand-${i + 1}`,
    description: null,
    productCount: 100 - i,
    active: true,
  }));

beforeEach(() => {
  router.push.mockReset();
  appStore.remove('closureNoticeSeen');
});

test.each([
  [0, 0, null],
  [1, 1, null],
  [3, 3, null],
  [8, 4, '+4 more'],
  [12, 4, '+8 more'],
  [100, 4, '+96 more'],
])('%i brands on a phone: %i chips and %s', (count, chips, more) => {
  const strip = phoneStrip(brands(count));
  expect(strip.chips).toHaveLength(chips);
  expect(strip.more > 0 ? `+${strip.more} more` : null).toBe(more);
});

test('the strip lists brands with products, most first, and "+N more" opens Brands', async () => {
  await renderWithProviders(<BrandStrip brands={[...brands(12), { id: 99, name: 'Empty', slug: 'empty', description: null, productCount: 0 }]} />);
  expect(screen.getByText('Shop by brand')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Brand 1' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Brand 5' })).toBeNull();
  await userEvent.press(screen.getByRole('button', { name: 'View all 8 more brands' }));
  expect(router.push).toHaveBeenCalledWith('/brands');
});

test('no brands with products: no heading, no box', async () => {
  await renderWithProviders(<BrandStrip brands={[{ id: 1, name: 'Empty', slug: 'empty', description: null, productCount: 0 }]} />);
  expect(screen.queryByText('Shop by brand')).toBeNull();
});

test('the collage takes featured products with photos first, then the first page', () => {
  expect(showcaseOf([geometryBox, notebook], [pencil, notebook]).map((product) => product.id)).toEqual([2, 9, 7]);
});

test('the trust row follows the store settings', () => {
  expect(trustItems({ freeDeliveryThreshold: 2000, urgentEnabled: true }).map((item) => item.text)).toEqual([
    'Pay when it arrives',
    'Urgent in Sahiwal, at your time',
    'On orders of ₨2,000 or more',
    '0326 7888 628',
  ]);
  expect(trustItems({ freeDeliveryThreshold: 0 })[2]).toMatchObject({ title: 'Fair prices' });
});

test('Home shows its sections in the website order', async () => {
  serveApi({
    '/api/categories': [
      { id: 1, name: 'Stationery' },
      { id: 2, name: 'Art Supplies' },
    ],
    '/api/brands': brands(12),
    '/api/products': (url: URL) =>
      url.searchParams.get('featured')
        ? { products: [notebook], pagination: { currentPage: 1, totalPages: 1 } }
        : { products: [geometryBox, pencil], pagination: { currentPage: 1, totalPages: 2, totalCount: 30 } },
    '/api/settings': { freeDeliveryThreshold: 2000, urgentEnabled: true },
    '/api/ordering': { open: true, today: '2026-11-22', message: null, nextOpenLabel: null },
  });
  await renderWithProviders(<HomeScreen />);
  await screen.findByText('Featured products');
  expect(screen.getByText('in Sahiwal')).toBeOnTheScreen();
  const order = ['Shop products', 'Shop by brand', 'Shop by category', 'Cash on delivery', 'Featured products', 'Shop our products', 'Visit or call us'];
  // Every text on the screen, in order: the sections' titles must come in the website's order.
  const texts = screen.getAllByText(/./).map((node) => [node.props.children].flat(Infinity).join(''));
  const positions = order.map((text) => texts.findIndex((value) => value.startsWith(text)));
  expect(positions.every((value, index) => value >= 0 && (index === 0 || value > positions[index - 1]))).toBe(true);
  expect(await screen.findByText('30 products')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Show more products' })).toBeOnTheScreen();
  expect(screen.getByText('On orders of ₨2,000 or more')).toBeOnTheScreen();
});

test('the day-off notice shows once per day', async () => {
  serveApi({ '/api/ordering': { open: false, today: '2026-11-22', message: 'Closed for Eid.', nextOpenLabel: 'Tomorrow' } });
  await renderWithProviders(<ClosureDialog />);
  expect(await screen.findByText('The shop is closed today.')).toBeOnTheScreen();
  expect(screen.getByText('Closed for Eid. Orders open again tomorrow.')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'OK' }));
  expect(screen.queryByText('The shop is closed today.')).toBeNull();
  expect(appStore.getString('closureNoticeSeen')).toBe('2026-11-22');
  await act(async () => {});
});

test('category tiles sharing a legacy id: both shown, no duplicate keys', async () => {
  const error = jest.spyOn(console, 'error');
  await renderWithProviders(
    <CategoryTiles
      categories={[
        { id: 5, name: 'Shadowing Category' },
        { id: 5, name: 'Shadowed Category' },
        { id: 1, name: 'Stationery' },
      ]}
      loading={false}
    />,
  );
  expect(screen.getByRole('link', { name: 'Shadowing Category' })).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: 'Shadowed Category' })).toBeOnTheScreen();
  expect(error.mock.calls.filter((call) => call.some((part) => String(part).includes('same key')))).toEqual([]);
  error.mockRestore();
});
