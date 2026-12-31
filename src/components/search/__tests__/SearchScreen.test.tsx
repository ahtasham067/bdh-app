import { onlineManager } from '@tanstack/react-query';
import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';

import { SearchScreen, suggestionPrice } from '@/components/search/SearchScreen';
import { renderWithProviders, serveApi } from '@/test/render';

jest.mock('expo-router', () => ({
  useFocusEffect: jest.fn(),
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };

const answer = {
  success: true,
  brands: [{ name: 'Dollar', slug: 'dollar', productCount: 12, categories: ['Stationery', 'Art Supplies', 'Office', 'Kids'] }],
  products: [
    { id: 3, name: 'Ball Pen (Blue)', slug: 'ball-pen-blue', category: 'Stationery', price: 20, inStock: true },
    { id: 4, name: 'Gel Pen Set', slug: null, category: 'Stationery', price: 150, hasSizes: true, priceRange: '₨150 - ₨300' },
  ],
};
const categories = [{ id: 1, name: 'Stationery' }];
const brands = [{ id: 4, name: 'Dollar', slug: 'dollar', productCount: 12, active: true }];

beforeEach(() => router.push.mockReset());
afterEach(() => act(async () => onlineManager.setOnline(true)));

test('suggestions once typing rests: brands with their count and categories, products, View all results', async () => {
  const urls = serveApi({ '/api/products/search': answer, '/api/categories': categories, '/api/brands': brands });
  await renderWithProviders(<SearchScreen />);
  await userEvent.type(screen.getByLabelText('Search products'), 'pen');
  expect(await screen.findByText('12 products')).toBeOnTheScreen();
  const asked = urls.filter((url) => url.pathname === '/api/products/search');
  expect(asked).toHaveLength(1);
  expect(asked[0].searchParams.get('q')).toBe('pen');
  expect(asked[0].searchParams.get('limit')).toBe('8');
  await userEvent.press(screen.getByRole('link', { name: 'Gel Pen Set, From ₨150' }));
  expect(router.push).toHaveBeenLastCalledWith('/products/4');
  await userEvent.press(screen.getByRole('link', { name: 'Dollar, 12 products' }));
  expect(router.push).toHaveBeenLastCalledWith('/brands/dollar');
  // Every category the answer gives is a link to the brand's page narrowed to it (search-autocomplete.tsx).
  expect(
    within(screen.getByTestId('brand-categories-dollar'))
      .getAllByRole('link')
      .map((chip) => chip.props.accessibilityLabel),
  ).toEqual(['Dollar in Stationery', 'Dollar in Art Supplies', 'Dollar in Office', 'Dollar in Kids']);
  // Each names its brand (two brands may share a category); the chip shows the category.
  expect(within(screen.getByTestId('brand-categories-dollar')).getByText('Art Supplies')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('link', { name: 'Dollar in Art Supplies' }));
  expect(router.push).toHaveBeenLastCalledWith('/brands/dollar?category=Art%20Supplies');
  await userEvent.press(screen.getByText('View all results for “pen”'));
  expect(router.push).toHaveBeenLastCalledWith('/products?search=pen');
});

test('a brand with one product: "1 product"', async () => {
  serveApi({
    '/api/products/search': { products: [], brands: [{ name: 'Piano', slug: 'piano', productCount: 1, categories: [] }] },
    '/api/categories': categories,
    '/api/brands': brands,
  });
  await renderWithProviders(<SearchScreen />);
  await userEvent.type(screen.getByLabelText('Search products'), 'pia');
  expect(await screen.findByText('1 product')).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: 'Piano, 1 product' })).toBeOnTheScreen();
  expect(screen.queryByTestId('brand-categories-piano')).toBeNull();
});

test('Search in a category: the suggestions and the results keep to it', async () => {
  const urls = serveApi({ '/api/products/search': answer, '/api/categories': categories, '/api/brands': brands });
  await renderWithProviders(<SearchScreen />);
  await userEvent.press(await screen.findByRole('radio', { name: 'Stationery' }));
  expect(screen.getByRole('button', { name: 'Search in: Stationery' })).toBeOnTheScreen();
  await userEvent.type(screen.getByLabelText('Search products'), 'pen');
  await screen.findByText('Ball Pen (Blue)');
  expect(urls.find((url) => url.pathname === '/api/products/search')?.searchParams.get('category')).toBe('Stationery');
  await userEvent.press(screen.getByRole('button', { name: 'Search' }));
  expect(router.push).toHaveBeenLastCalledWith('/categories/stationery?search=pen');
  await userEvent.press(screen.getByRole('radio', { name: 'Dollar' }));
  await userEvent.press(screen.getByRole('button', { name: 'Search' }));
  expect(router.push).toHaveBeenLastCalledWith('/brands/dollar?search=pen');
});

// An imported category answers its legacy id, which another category can have too (src/api/catalog.ts).
test('two categories with the same id: both can be picked, and React logs no error about their keys', async () => {
  const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  serveApi({
    '/api/categories': [
      { id: 5, name: 'Art Supplies' },
      { id: 5, name: 'Craft Paper' },
    ],
    '/api/brands': brands,
  });
  await renderWithProviders(<SearchScreen />);
  expect(await screen.findByRole('radio', { name: 'Art Supplies' })).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('radio', { name: 'Craft Paper' }));
  expect(screen.getByRole('radio', { name: 'Craft Paper', checked: true })).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: 'Art Supplies', checked: false })).toBeOnTheScreen();
  expect(errors.mock.calls.map(([message, ...values]) => [message, values])).toEqual([]);
  errors.mockRestore();
});

test('offline: no suggestions are asked for; the search still opens the saved results', async () => {
  const urls = serveApi({ '/api/products/search': answer, '/api/categories': categories, '/api/brands': brands });
  await act(async () => onlineManager.setOnline(false));
  await renderWithProviders(<SearchScreen />);
  await userEvent.type(screen.getByLabelText('Search products'), 'pen');
  await new Promise((resolve) => setTimeout(resolve, 400));
  expect(urls.some((url) => url.pathname === '/api/products/search')).toBe(false);
  expect(screen.queryByTestId('search-suggestions')).toBeNull();
  await userEvent.press(screen.getByRole('button', { name: 'Search' }));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/products?search=pen'));
});

test('suggestion prices as the website words them', () => {
  expect(suggestionPrice({ id: 1, name: 'A', price: 20 })).toBe('₨20');
  expect(suggestionPrice({ id: 2, name: 'B', price: 45, hasSizes: true, priceRange: '₨45 - ₨90' })).toBe('From ₨45');
});
