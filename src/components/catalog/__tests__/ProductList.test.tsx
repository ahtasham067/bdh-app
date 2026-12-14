import { onlineManager } from '@tanstack/react-query';
import { act, screen, userEvent, waitFor } from '@testing-library/react-native';

import { emptyMessage, ProductList } from '@/components/catalog/ProductList';
import { PRICE_HINT } from '@/components/catalog/FiltersSheet';
import { NOT_SAVED } from '@/components/ui/States';
import { geometryBox, notebook } from '@/test/fixtures';
import { queryKeys } from '@/api/queries';
import { page, renderWithProviders, serveApi, testQueryClient, withProviders } from '@/test/render';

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

// The website checks the link's category and brand (app/products/page.tsx, chosenBrand) and filters combine (AND).
describe('the category and the brand from the link are checked, and kept together', () => {
  const lastParams = () => router.setParams.mock.lastCall?.[0] as unknown;
  const NOPE = 'The category “Nope” is no longer available. Showing all products.';

  test('picking a category keeps the brand; removing it keeps the brand too', async () => {
    mockParams = { brand: 'dollar' };
    const urls = serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [dollar] });
    const shown = await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
    await screen.findByRole('button', { name: 'Remove filter Brand: Dollar' });
    await userEvent.press(screen.getByRole('button', { name: 'Art Supplies' }));
    // The whole object: a `brand: undefined` would remove the brand.
    expect(lastParams()).toStrictEqual({ category: 'Art Supplies' });

    mockParams = { brand: 'dollar', category: 'Art Supplies' };
    await shown.rerender(withProviders(<ProductList page={{ kind: 'all' }} />, shown.client));
    await screen.findByRole('button', { name: 'Remove filter Category: Art Supplies' });
    expect(screen.getByRole('button', { name: 'Remove filter Brand: Dollar' })).toBeOnTheScreen();
    await waitFor(() => expect(listUrls(urls).some((url) => url.searchParams.get('category') === 'Art Supplies')).toBe(true));
    const both = listUrls(urls).find((url) => url.searchParams.get('category') === 'Art Supplies')!;
    expect(both.searchParams.get('brand')).toBe('dollar');
    await userEvent.press(screen.getByRole('button', { name: 'Remove filter Category: Art Supplies' }));
    expect(lastParams()).toStrictEqual({ category: undefined });
  });

  test('a category that no longer exists: all products, the notice, and nothing asked with it', async () => {
    mockParams = { category: 'Nope' };
    const client = testQueryClient();
    client.setQueryData(queryKeys.categories(), categories);
    const urls = serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [dollar] });
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />, client);
    expect(await screen.findByText(NOPE)).toBeOnTheScreen();
    expect(await screen.findByText('1 product')).toBeOnTheScreen();
    expect(listUrls(urls).length).toBeGreaterThan(0);
    expect(listUrls(urls).every((url) => url.searchParams.get('category') === null)).toBe(true);
    expect(urls.filter((url) => url.pathname === '/api/brands').every((url) => url.searchParams.get('category') === null)).toBe(true);
    expect(screen.queryByRole('button', { name: /^Remove filter Category/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'All' })).toBeSelected();
    // Picking a brand drops the category that no longer exists (the website's brand links don't carry it).
    await userEvent.press(screen.getByRole('button', { name: 'Dollar, 12' }));
    expect(lastParams()).toStrictEqual({ brand: 'dollar', category: undefined });
  });

  test('while the categories load, the products wait: no request carries an unchecked category', async () => {
    mockParams = { category: 'Nope' };
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    const urls = serveApi({
      '/api/products': page([notebook]),
      '/api/categories': async () => {
        await held;
        return categories;
      },
      '/api/brands': [dollar],
    });
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
    await waitFor(() => expect(urls.some((url) => url.pathname === '/api/categories')).toBe(true));
    await act(async () => {});
    expect(listUrls(urls)).toHaveLength(0);
    expect(screen.queryByText(NOPE)).toBeNull();
    await act(async () => answer());
    expect(await screen.findByText(NOPE)).toBeOnTheScreen();
    await waitFor(() => expect(listUrls(urls)).toHaveLength(1));
    expect(listUrls(urls)[0].searchParams.get('category')).toBeNull();
  });

  test('"all" is no category, with no notice', async () => {
    mockParams = { category: 'all' };
    const urls = serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [dollar] });
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
    expect(await screen.findByText('1 product')).toBeOnTheScreen();
    expect(listUrls(urls).every((url) => url.searchParams.get('category') === null)).toBe(true);
    expect(screen.queryByText(/is no longer available/)).toBeNull();
  });

  test('a brand that is not on sale is ignored: no chip, no filter, no notice', async () => {
    mockParams = { brand: 'nope' };
    const client = testQueryClient();
    client.setQueryData(queryKeys.brands(), [dollar]);
    const urls = serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [dollar] });
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />, client);
    expect(await screen.findByText('1 product')).toBeOnTheScreen();
    expect(listUrls(urls).length).toBeGreaterThan(0);
    expect(listUrls(urls).every((url) => url.searchParams.get('brand') === null)).toBe(true);
    expect(screen.queryByRole('button', { name: /^Remove filter Brand/ })).toBeNull();
    expect(screen.queryByText(/is no longer available/)).toBeNull();
  });

  test("a brand outside the category's brand chips still applies, named from all brands", async () => {
    mockParams = { brand: 'dollar', category: 'Art Supplies' };
    const urls = serveApi({
      '/api/products': page([]),
      '/api/categories': categories,
      // The category's brands leave Dollar out; all brands have it.
      '/api/brands': (url: URL) => (url.searchParams.get('category') ? [] : [dollar]),
    });
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
    expect(await screen.findByText('No Dollar products in Art Supplies')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Remove filter Brand: Dollar' })).toBeOnTheScreen();
    expect(listUrls(urls).at(-1)!.searchParams.get('brand')).toBe('dollar');
  });

  test("a category's page ignores a brand that is not on sale", async () => {
    mockParams = { brand: 'nope' };
    const urls = serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [dollar] });
    await renderWithProviders(<ProductList page={{ kind: 'category', category: categories[0] }} />);
    expect(await screen.findByText('1 product')).toBeOnTheScreen();
    expect(listUrls(urls).length).toBeGreaterThan(0);
    expect(listUrls(urls).every((url) => url.searchParams.get('brand') === null && url.searchParams.get('category') === 'Stationery')).toBe(true);
    expect(screen.queryByRole('button', { name: /^Remove filter Brand/ })).toBeNull();
  });

  test('offline with nothing saved: the category applies as given (nothing to check it against)', async () => {
    mockParams = { category: 'Kites' };
    serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [dollar] });
    await act(async () => onlineManager.setOnline(false));
    const { client } = await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
    expect(await screen.findByText(NOT_SAVED)).toBeOnTheScreen();
    expect(screen.queryByText(/is no longer available/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Remove filter Category: Kites' })).toBeOnTheScreen();
    expect(
      client
        .getQueryCache()
        .findAll({ queryKey: ['list'] })
        .map((query) => query.queryKey),
    ).toEqual([['list', expect.objectContaining({ category: 'Kites' })]]);
  });
});
