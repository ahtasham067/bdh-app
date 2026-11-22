import { onlineManager } from '@tanstack/react-query';
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';

import { emptyMessage, ProductList } from '@/components/catalog/ProductList';
import { PRICE_HINT } from '@/components/catalog/FiltersSheet';
import { NOT_SAVED } from '@/components/ui/States';
import { geometryBox, notebook } from '@/test/fixtures';
import { page, renderWithProviders, serveApi } from '@/test/render';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: { push: jest.fn(), replace: jest.fn(), setParams: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
const { router } = jest.requireMock('expo-router') as { router: Record<'push' | 'replace' | 'setParams', jest.Mock> };

const categories = [
  { id: 1, name: 'Stationery', description: 'Pens, notebooks and more' },
  { id: 2, name: 'Art Supplies' },
];
const dollar = { id: 4, name: 'Dollar', slug: 'dollar', description: null, productCount: 12, active: true };

beforeEach(() => {
  mockParams = {};
  Object.values(router).forEach((fn) => typeof fn === 'function' && 'mockReset' in fn && fn.mockReset());
});
afterEach(() => act(async () => onlineManager.setOnline(true)));

const listUrls = (urls: URL[]) => urls.filter((url) => url.pathname === '/api/products');

test('all products: 20 a page, with sizes, the count and the cards', async () => {
  const urls = serveApi({ '/api/products': page([notebook, geometryBox]), '/api/categories': categories, '/api/brands': [dollar] });
  await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
  expect(await screen.findByText('2 products')).toBeOnTheScreen();
  expect(screen.getByTestId(`product-card-${notebook.id}`)).toBeOnTheScreen();
  const query = listUrls(urls)[0].searchParams;
  expect(query.get('perPage')).toBe('20');
  expect(query.get('include_sizes')).toBe('true');
  expect(query.get('category')).toBeNull();
});

test('filters from the params: AND query, the count, removable chips and Clear filters', async () => {
  mockParams = { category: 'Stationery', brand: 'dollar', search: 'pen', min: '100' };
  const urls = serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [dollar] });
  await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
  expect(await screen.findByRole('button', { name: 'Remove filter Brand: Dollar' })).toBeOnTheScreen();
  const query = listUrls(urls)[0].searchParams;
  expect([query.get('category'), query.get('brand'), query.get('search'), query.get('minPrice')]).toEqual(['Stationery', 'dollar', 'pen', '100']);
  expect(screen.getByRole('button', { name: 'Filters, 3 chosen' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Remove filter Category: Stationery' })).toBeOnTheScreen();
  // A search that names a brand (here the stub answers Dollar) shows its page and categories.
  expect(await screen.findByText('A brand matches your search')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Remove filter Search: pen' }));
  expect(router.setParams).toHaveBeenLastCalledWith({ search: undefined });
  await userEvent.press(screen.getAllByRole('button', { name: 'Clear filters' })[0]);
  expect(router.setParams).toHaveBeenLastCalledWith({
    search: undefined,
    brand: undefined,
    category: undefined,
    sort: undefined,
    min: undefined,
    max: undefined,
  });
});

test('the search runs once typing rests and goes into the params', async () => {
  serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [] });
  await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
  await userEvent.type(screen.getByLabelText('Search products'), 'pen');
  await waitFor(() => expect(router.setParams).toHaveBeenCalledWith({ search: 'pen' }));
  expect(router.setParams).toHaveBeenCalledTimes(1);
});

test('the empty list words', async () => {
  expect(emptyMessage({ priced: true, search: 'pen', brand: null, category: null, categoryPage: false })).toBe('No products found in this price range');
  expect(emptyMessage({ priced: false, search: 'pen', brand: 'Dollar', category: 'Pens', categoryPage: true })).toBe('No products found matching your search');
  expect(emptyMessage({ priced: false, search: '', brand: 'Dollar', category: 'Pens', categoryPage: false })).toBe('No Dollar products in Pens');
  expect(emptyMessage({ priced: false, search: '', brand: null, category: null, categoryPage: false })).toBe('No products found');

  mockParams = { brand: 'dollar', category: 'Art Supplies' };
  serveApi({ '/api/products': page([]), '/api/categories': categories, '/api/brands': [dollar] });
  await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
  expect(await screen.findByText('No Dollar products in Art Supplies')).toBeOnTheScreen();
  expect(screen.getAllByRole('button', { name: 'Clear filters' }).length).toBeGreaterThan(0);
});

test('Filters: sort applies at once, the price on Apply (swapped), a bad price shows the hint', async () => {
  serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [dollar] });
  await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
  await screen.findByText('1 product');
  await userEvent.press(screen.getByRole('button', { name: 'Sort by: Newest first' }));
  await userEvent.press(screen.getByRole('radio', { name: 'Price: low to high' }));
  expect(router.setParams).toHaveBeenLastCalledWith({ sort: 'price_asc' });
  await userEvent.type(screen.getByLabelText('Lowest price'), '500');
  await userEvent.type(screen.getByLabelText('Highest price'), '100');
  await userEvent.press(screen.getByRole('button', { name: 'Apply' }));
  expect(router.setParams).toHaveBeenLastCalledWith({ min: '100', max: '500' });
  await userEvent.clear(screen.getByLabelText('Lowest price'));
  await userEvent.type(screen.getByLabelText('Lowest price'), 'abc');
  await userEvent.press(screen.getByRole('button', { name: 'Apply' }));
  expect(screen.getByRole('alert')).toHaveTextContent(PRICE_HINT);
  await userEvent.press(screen.getByText('Dollar'));
  expect(router.setParams).toHaveBeenLastCalledWith({ brand: 'dollar' });
});

test('a category page: its products, its words, and the brands in it', async () => {
  const urls = serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [dollar] });
  await renderWithProviders(<ProductList page={{ kind: 'category', category: categories[0] }} />);
  expect(await screen.findByText('Pens, notebooks and more')).toBeOnTheScreen();
  expect(listUrls(urls)[0].searchParams.get('category')).toBe('Stationery');
  expect(urls.some((url) => url.pathname === '/api/brands' && url.searchParams.get('category') === 'Stationery')).toBe(true);
  await userEvent.press(screen.getByRole('button', { name: 'Remove filter Category: Stationery' }));
  expect(router.replace).toHaveBeenCalledWith('/products');
});

test("a brand's page: its categories as chips, filtered in place", async () => {
  const urls = serveApi({ '/api/products': page([notebook]), '/api/categories': categories });
  const brand = { ...dollar, categories: [{ name: 'Stationery', productCount: 9 }] };
  await renderWithProviders(<ProductList page={{ kind: 'brand', brand }} />);
  expect(await screen.findByText('All in Dollar')).toBeOnTheScreen();
  expect(listUrls(urls)[0].searchParams.get('brand')).toBe('dollar');
  await userEvent.press(screen.getByRole('button', { name: 'Stationery, 9' }));
  expect(router.setParams).toHaveBeenLastCalledWith({ category: 'Stationery' });
});

test('offline with nothing saved for these filters', async () => {
  mockParams = { search: 'never' };
  serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [] });
  await act(async () => onlineManager.setOnline(false));
  await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
  expect(await screen.findByText(NOT_SAVED)).toBeOnTheScreen();
  expect(screen.getAllByRole('button', { name: 'Clear filters' }).length).toBeGreaterThan(0);
  expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
});
