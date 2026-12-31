// The lists, their filters, Categories, Brands and Search on small, normal and large phones and at
// every text size (src/test/layout.ts).
import { screen, userEvent } from '@testing-library/react-native';

import { ProductList } from '@/components/catalog/ProductList';
import { SearchScreen } from '@/components/search/SearchScreen';
import { geometryBox, LONG, LONG_NAMES, notebook } from '@/test/fixtures';
import { layoutOf, PHONES, problemsOnPhones, setPhone, type Box } from '@/test/layout';
import { page, renderWithProviders, serveApi } from '@/test/render';
import { space } from '@/theme/tokens';

import CategoriesScreen from '../../../../app/(tabs)/(categories)/categories/index';
import BrandsScreen from '../../../../app/(tabs)/(home)/brands/index';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useFocusEffect: jest.fn(),
  router: { push: jest.fn(), replace: jest.fn(), setParams: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));

const NAMES = ['Stationery', 'Art Supplies', 'Toys and Games', 'Office Supplies', 'School Bags', 'Party Decorations'];
const categories = Array.from({ length: 13 }, (_, i) => ({ id: i + 1, name: NAMES[i] ?? `Group ${i + 1}`, description: 'Pens, notebooks and more' }));
const brand = (id: number, name: string) => ({ id, name, slug: name.toLowerCase().replace(/\W+/g, '-'), description: null, productCount: 128, active: true });
const brands = [brand(4, 'Dollar'), brand(5, 'Faber-Castell Creative Studio'), ...Array.from({ length: 12 }, (_, i) => brand(10 + i, `Brand ${i + 1}`))];

const right = (box: Box) => box.x + box.width;
const middle = (box: Box) => box.x + box.width / 2;

beforeEach(() => {
  mockParams = {};
  serveApi({ '/api/products': page([{ ...notebook, name: LONG.product }, geometryBox]), '/api/categories': categories, '/api/brands': brands });
});

test('all products: nothing cut, overlapping, past an edge or too small to tap, on any phone', async () => {
  await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
  await screen.findByText('Showing 2 products');
  expect(await problemsOnPhones()).toEqual({});
}, 30_000);

test('with every filter on: the tool row and its chips', async () => {
  mockParams = { category: 'Stationery', brand: 'faber-castell-creative-studio', search: 'coloured pencils', min: '100', max: '12500', sort: 'price_desc' };
  await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
  await screen.findByRole('button', { name: 'Remove filter Brand: Faber-Castell Creative Studio' });
  expect(await problemsOnPhones()).toEqual({});
}, 30_000);

test.each([
  ['no filter', {}, 'Filters', 'Sort: Newest first'],
  [
    'three filters and the longest order',
    { category: 'Stationery', brand: 'dollar', min: '100', sort: 'price_desc' },
    'Filters, 3 chosen',
    'Sort: Price: high to low',
  ],
])(
  'Filters and Sort, %s: they share the whole width, each with its words whole and in its middle',
  async (_, params, filters, sort) => {
    mockParams = params;
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
    await screen.findByText('Showing 2 products');
    for (const phone of PHONES) {
      await setPhone(phone);
      const boxes = await layoutOf(phone);
      const [first, second] = [filters, sort].map((name) => boxes.find((box) => box.kind === 'control' && box.name === name)!);
      const sides = { left: space.lg, right: phone.width - space.lg };
      // From one side of the page to the other, side by side or each on a line of its own.
      expect(Math.abs(first.x - sides.left)).toBeLessThanOrEqual(1);
      expect(Math.abs(right(second) - sides.right)).toBeLessThanOrEqual(1);
      if (second.y >= first.y + first.height) {
        expect(Math.abs(right(first) - sides.right)).toBeLessThanOrEqual(1);
        expect(Math.abs(second.x - sides.left)).toBeLessThanOrEqual(1);
      }
      for (const button of [first, second]) {
        const inside = boxes.filter((box) => inButton(box, button));
        const drawn = { x: Math.min(...inside.map((box) => box.x)), end: Math.max(...inside.map(right)) };
        expect(Math.abs((drawn.x + drawn.end) / 2 - middle(button))).toBeLessThanOrEqual(1);
        for (const text of inside.filter((box) => box.kind === 'text')) expect([text.cutOff, text.cutWord]).toEqual([false, undefined]);
      }
    }
  },
  30_000,
);

function inButton(box: Box, button: Box): boolean {
  for (let parent = box.parent; parent; parent = parent.parent) if (parent === button) return true;
  return false;
}

test('the filter sheet, with a price that can’t be read', async () => {
  mockParams = { category: 'Stationery', brand: 'dollar' };
  await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
  await screen.findByText('Showing 2 products');
  await userEvent.press(screen.getByRole('button', { name: 'Filters, 2 chosen' }));
  await userEvent.type(screen.getByLabelText('Lowest price'), 'abc');
  await userEvent.press(screen.getByRole('button', { name: 'Apply' }));
  expect(screen.getByRole('alert')).toBeOnTheScreen();
  expect(await problemsOnPhones()).toEqual({});
}, 30_000);

test('a category’s page and a brand’s', async () => {
  const { unmount } = await renderWithProviders(<ProductList page={{ kind: 'category', category: categories[0] }} />);
  await screen.findByText('Showing 2 products');
  expect(await problemsOnPhones()).toEqual({});
  await unmount();
  const entry = { ...brands[1], categories: NAMES.map((name, i) => ({ name, productCount: 100 - i })) };
  await renderWithProviders(<ProductList page={{ kind: 'brand', brand: entry }} />);
  await screen.findByText('All categories');
  expect(await problemsOnPhones()).toEqual({});
}, 40_000);

test('Categories and Brands', async () => {
  const { unmount } = await renderWithProviders(<CategoriesScreen />);
  await screen.findByRole('link', { name: 'Party Decorations' });
  expect(await problemsOnPhones()).toEqual({});
  await unmount();
  await renderWithProviders(<BrandsScreen />);
  await screen.findByText('Faber-Castell Creative Studio');
  expect(await problemsOnPhones()).toEqual({});
}, 40_000);

test('Search: where to search, then the suggestions', async () => {
  serveApi({
    '/api/categories': categories,
    '/api/brands': brands,
    '/api/products/search': {
      success: true,
      brands: [{ name: 'Faber-Castell Creative Studio', slug: 'faber', productCount: 128, categories: NAMES }],
      products: [
        { id: 3, name: LONG.product, slug: 'pens', category: 'Office Supplies', price: 1250, inStock: true },
        { id: 4, name: 'Gel Pen Set', slug: 'gel', category: 'Stationery', price: 150, hasSizes: true, priceRange: '₨150 - ₨300' },
      ],
    },
  });
  await renderWithProviders(<SearchScreen />);
  await screen.findByRole('radio', { name: 'Stationery' });
  expect(await problemsOnPhones()).toEqual({});
  await userEvent.type(screen.getByLabelText('Search products'), 'pen');
  await screen.findByText('128 products');
  expect(await problemsOnPhones(LONG_NAMES)).toEqual({});
}, 40_000);
