import { onlineManager, QueryClient } from '@tanstack/react-query';
import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';

import { emptyMessage, ProductList, type ListPage } from '@/components/catalog/ProductList';
import { PRICE_HINT } from '@/components/catalog/FiltersSheet';
import { NOT_SAVED } from '@/components/ui/States';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';
import { geometryBox, notebook } from '@/test/fixtures';
import { queryKeys } from '@/api/queries';
import { page, renderWithProviders, reply, serveApi, testQueryClient, withProviders } from '@/test/render';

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
  expect(await screen.findByText('Showing 2 products')).toBeOnTheScreen();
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
  await screen.findByText('Showing 1 product');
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
  expect(await screen.findByText('All categories')).toBeOnTheScreen();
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
    expect(await screen.findByText('Showing 1 product')).toBeOnTheScreen();
    expect(listUrls(urls).length).toBeGreaterThan(0);
    expect(listUrls(urls).every((url) => url.searchParams.get('category') === null)).toBe(true);
    expect(urls.filter((url) => url.pathname === '/api/brands').every((url) => url.searchParams.get('category') === null)).toBe(true);
    expect(screen.queryByRole('button', { name: /^Remove filter Category/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'All products' })).toBeSelected();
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

  // A list that never goes stale by itself, as a saved list on the phone within its hour.
  const freshClient = () => new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity, staleTime: Infinity } } });
  const held = <T,>(value: T) => {
    let answer = () => {};
    const gate = new Promise<void>((resolve) => (answer = resolve));
    return {
      route: async () => {
        await gate;
        return value;
      },
      answer: () => act(async () => answer()),
    };
  };

  test('a known category never waits, even while the saved categories refresh', async () => {
    mockParams = { category: 'Stationery' };
    const client = testQueryClient();
    client.setQueryData(queryKeys.categories(), categories);
    const slow = held(categories);
    const urls = serveApi({ '/api/products': page([notebook]), '/api/categories': slow.route, '/api/brands': [dollar] });
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />, client);
    await waitFor(() => expect(listUrls(urls)).toHaveLength(1));
    expect(listUrls(urls)[0].searchParams.get('category')).toBe('Stationery');
    // Asked while the categories were still on their way (not after they failed or answered).
    expect(client.getQueryState(queryKeys.categories())).toMatchObject({ fetchStatus: 'fetching', status: 'success', errorUpdateCount: 0 });
    expect(await screen.findByText('Showing 1 product')).toBeOnTheScreen();
    await slow.answer();
  });

  test('once dropped, a refresh in the background does not bring the category back', async () => {
    mockParams = { category: 'Nope' };
    const slow = held(categories);
    serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [dollar] });
    const { client } = await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
    expect(await screen.findByText(NOPE)).toBeOnTheScreen();
    expect(await screen.findByText('Showing 1 product')).toBeOnTheScreen();
    serveApi({ '/api/products': page([notebook]), '/api/categories': slow.route, '/api/brands': [dollar] });
    await act(async () => void client.invalidateQueries({ queryKey: queryKeys.categories() }));
    await act(async () => {});
    expect(client.getQueryState(queryKeys.categories())?.fetchStatus).toBe('fetching');
    expect(screen.getByText(NOPE)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Remove filter Category/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeOnTheScreen();
    expect(screen.getByText('Showing 1 product')).toBeOnTheScreen();
    await slow.answer();
  });

  test('a category the saved list is too old to know: asked once more, then it applies', async () => {
    mockParams = { category: 'Kites' };
    const client = freshClient();
    client.setQueryData(queryKeys.categories(), categories);
    const urls = serveApi({ '/api/products': page([notebook]), '/api/categories': [...categories, { id: 3, name: 'Kites' }], '/api/brands': [dollar] });
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />, client);
    expect(await screen.findByRole('button', { name: 'Remove filter Category: Kites' })).toBeOnTheScreen();
    await waitFor(() => expect(listUrls(urls)).toHaveLength(1));
    expect(listUrls(urls)[0].searchParams.get('category')).toBe('Kites');
    expect(urls.filter((url) => url.pathname === '/api/categories')).toHaveLength(1);
    expect(screen.queryByText(/is no longer available/)).toBeNull();
  });

  test("a brand only the category's fresher brand list has still applies", async () => {
    mockParams = { category: 'Art Supplies', brand: 'fresh' };
    const client = freshClient();
    client.setQueryData(queryKeys.categories(), categories);
    client.setQueryData(queryKeys.brands(), [dollar]);
    const fresh = { id: 9, name: 'Fresh', slug: 'fresh', description: null, productCount: 3, active: true };
    const urls = serveApi({
      '/api/products': page([notebook]),
      '/api/categories': categories,
      '/api/brands': (url: URL) => (url.searchParams.get('category') === 'Art Supplies' ? [fresh] : [dollar]),
    });
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />, client);
    expect(await screen.findByRole('button', { name: 'Remove filter Brand: Fresh' })).toBeOnTheScreen();
    await waitFor(() => expect(listUrls(urls).at(-1)?.searchParams.get('brand')).toBe('fresh'));
    expect(screen.getByRole('button', { name: 'Fresh, 3' })).toBeSelected();
  });

  test('the categories cannot be loaded: the category applies as given', async () => {
    mockParams = { category: 'Kites' };
    const urls = serveApi({ '/api/products': page([notebook]), '/api/categories': reply(500, { error: 'Server error' }), '/api/brands': [dollar] });
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
    await waitFor(() => expect(listUrls(urls)).toHaveLength(1));
    expect(listUrls(urls)[0].searchParams.get('category')).toBe('Kites');
    expect(screen.queryByText(/is no longer available/)).toBeNull();
  });

  test('the categories failed once and wait to be asked again: the category applies as given meanwhile', async () => {
    // On fake timers: TanStack's 60 s retry sleep outlives client.clear(), and on the real clock it would
    // keep the Jest worker running a minute after this file.
    jest.useFakeTimers();
    mockParams = { category: 'Kites' };
    const client = new QueryClient({ defaultOptions: { queries: { retry: 3, retryDelay: 60_000, gcTime: Infinity } } });
    try {
      const urls = serveApi({ '/api/products': page([notebook]), '/api/categories': reply(500, { error: 'Server error' }), '/api/brands': [dollar] });
      await renderWithProviders(<ProductList page={{ kind: 'all' }} />, client);
      await waitFor(() => expect(listUrls(urls)).toHaveLength(1));
      expect(listUrls(urls)[0].searchParams.get('category')).toBe('Kites');
      expect(client.getQueryState(queryKeys.categories())).toMatchObject({ fetchStatus: 'fetching', fetchFailureCount: 1 });
    } finally {
      client.clear();
      jest.useRealTimers();
    }
  });

  test('a pull while the products wait asks the categories again, not the products', async () => {
    mockParams = { category: 'Nope' };
    const slow = held(categories);
    const urls = serveApi({ '/api/products': page([notebook]), '/api/categories': slow.route, '/api/brands': [dollar] });
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
    await waitFor(() => expect(urls.some((url) => url.pathname === '/api/categories')).toBe(true));
    const pull = screen.getByTestId('product-list').props.refreshControl.props.onRefresh as () => void;
    await act(async () => pull());
    await act(async () => {});
    expect(listUrls(urls)).toHaveLength(0);
    await slow.answer();
    expect(await screen.findByText(NOPE)).toBeOnTheScreen();
    await waitFor(() => expect(listUrls(urls)).toHaveLength(1));
    expect(listUrls(urls).every((url) => url.searchParams.get('category') === null)).toBe(true);
  });

  test('"all" is no category, with no notice', async () => {
    mockParams = { category: 'all' };
    const urls = serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [dollar] });
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
    expect(await screen.findByText('Showing 1 product')).toBeOnTheScreen();
    expect(listUrls(urls).every((url) => url.searchParams.get('category') === null)).toBe(true);
    expect(screen.queryByText(/is no longer available/)).toBeNull();
  });

  test('a brand that is not on sale is ignored: no chip, no filter, no notice', async () => {
    mockParams = { brand: 'nope' };
    const client = testQueryClient();
    client.setQueryData(queryKeys.brands(), [dollar]);
    const urls = serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [dollar] });
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />, client);
    expect(await screen.findByText('Showing 1 product')).toBeOnTheScreen();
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
    expect(await screen.findByText('Showing 1 product')).toBeOnTheScreen();
    expect(listUrls(urls).length).toBeGreaterThan(0);
    expect(listUrls(urls).every((url) => url.searchParams.get('brand') === null && url.searchParams.get('category') === 'Stationery')).toBe(true);
    expect(screen.queryByRole('button', { name: /^Remove filter Brand/ })).toBeNull();
  });

  test('offline with the categories saved: an unknown one is dropped at once, and the saved products show', async () => {
    mockParams = { category: 'Nope' };
    const client = testQueryClient();
    client.setQueryData(queryKeys.categories(), categories);
    client.setQueryData(queryKeys.list({}), { pages: [page([notebook])], pageParams: [1] });
    serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [dollar] });
    await act(async () => onlineManager.setOnline(false));
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />, client);
    expect(await screen.findByText(NOPE)).toBeOnTheScreen();
    expect(screen.getByTestId(`product-card-${notebook.id}`)).toBeOnTheScreen();
    expect(screen.queryByText(NOT_SAVED)).toBeNull();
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

// The website's words on the list (products-client.tsx); the headers keep the screen names.
describe("the list's words", () => {
  const LEAD = 'Browse our full range of quality stationery and general store items. Find everything you need for your home, office and school.';
  const thirty = (products: unknown[]) => ({ products, pagination: { currentPage: 1, totalPages: 1, totalCount: 30 } });

  test('all products: the lead, and "Showing" the products shown so far (not the total)', async () => {
    serveApi({ '/api/products': thirty([notebook, geometryBox]), '/api/categories': categories, '/api/brands': [dollar] });
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
    expect(await screen.findByText('Showing 2 products')).toBeOnTheScreen();
    expect(screen.getByText(LEAD)).toBeOnTheScreen();
    expect(screen.queryByText(/30/)).toBeNull();
  });

  test('no count while the next list is on its way (the previous products still show)', async () => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    serveApi({
      '/api/products': async (url: URL) => {
        if (url.searchParams.get('sort')) await held;
        return page(url.searchParams.get('sort') ? [notebook] : [notebook, geometryBox]);
      },
      '/api/categories': categories,
      '/api/brands': [dollar],
    });
    const shown = await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
    expect(await screen.findByText('Showing 2 products')).toBeOnTheScreen();
    mockParams = { sort: 'price_asc' };
    await shown.rerender(withProviders(<ProductList page={{ kind: 'all' }} />, shown.client));
    await act(async () => {});
    expect(screen.getByTestId(`product-card-${geometryBox.id}`)).toBeOnTheScreen();
    expect(screen.queryByText(/^Showing/)).toBeNull();
    await act(async () => answer());
    expect(await screen.findByText('Showing 1 product')).toBeOnTheScreen();
  });

  test('a brand\'s page: its lead, "{brand} by category" with All categories and the brand\'s own total', async () => {
    const brand = {
      ...dollar,
      description: null,
      categories: [
        { name: 'Stationery', productCount: 9 },
        { name: 'Art Supplies', productCount: 3 },
      ],
    };
    serveApi({ '/api/products': page([notebook]), '/api/categories': categories });
    const shown = await renderWithProviders(<ProductList page={{ kind: 'brand', brand }} />);
    expect(await screen.findByText('Dollar products at Bharawan Di Hatti, Sahiwal, by category.')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Dollar by category' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'All categories, 12' })).toBeSelected();
    expect(screen.getByText('12 products')).toBeOnTheScreen();
    // A category picked: the header still gives the brand's total, not the list's.
    mockParams = { category: 'Art Supplies' };
    await shown.rerender(withProviders(<ProductList page={{ kind: 'brand', brand }} />, shown.client));
    expect(await screen.findByRole('button', { name: 'Art Supplies, 3' })).toBeSelected();
    expect(screen.getByText('12 products')).toBeOnTheScreen();
  });

  test("a brand's page: its own description; no categories reads as the website's", async () => {
    serveApi({ '/api/products': page([]), '/api/categories': categories });
    const shown = await renderWithProviders(<ProductList page={{ kind: 'brand', brand: { ...dollar, description: ' Pens since 1990. ', categories: [] } }} />);
    expect(await screen.findByText('Pens since 1990.')).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'No Dollar products on sale right now' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^All categories/ })).toBeNull();
    await shown.unmount();
    // A description of spaces only is none: the website's words instead.
    const blank = await renderWithProviders(<ProductList page={{ kind: 'brand', brand: { ...dollar, description: '   ', categories: [] } }} />);
    expect(await screen.findByText('Dollar products at Bharawan Di Hatti, Sahiwal, by category.')).toBeOnTheScreen();
    await blank.unmount();
  });

  test('the Filters sheet: "Filter by category" from All products, "Filter by brand", and All brands closes it first', async () => {
    serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [dollar] });
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
    await screen.findByText('Showing 1 product');
    expect(screen.getByRole('header', { name: 'Filter by category' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'All products' })).toBeSelected();
    expect(screen.getByRole('header', { name: 'Filter by brand' })).toBeOnTheScreen();
    // The chip "All brands" (a filter) and the link "All brands" (the Brands screen) are two things.
    expect(screen.getByRole('button', { name: 'All brands' })).toBeOnTheScreen();
    const { BottomSheetModal } = jest.requireMock('@gorhom/bottom-sheet') as { BottomSheetModal: { prototype: { dismiss: () => void } } };
    const dismiss = jest.spyOn(BottomSheetModal.prototype, 'dismiss');
    await userEvent.press(screen.getByRole('link', { name: 'All brands' }));
    expect(router.push).toHaveBeenLastCalledWith('/brands');
    // Closed first, so the sheet doesn't stay over Brands.
    expect(dismiss).toHaveBeenCalledTimes(1);
    expect(dismiss.mock.invocationCallOrder[0]).toBeLessThan(router.push.mock.invocationCallOrder.at(-1)!);
    dismiss.mockRestore();
  });
});

// NON_FUNCTIONAL "Lists": the next page's spinner "only if it takes > 300 ms".
test('the next page: no spinner in its first 300 ms, then the spinner; the count stays meanwhile', async () => {
  jest.useFakeTimers();
  try {
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    const urls = serveApi({
      '/api/products': async (url: URL) => {
        const at = Number(url.searchParams.get('page'));
        if (at === 2) await held;
        return { products: at === 2 ? [geometryBox] : [notebook], pagination: { currentPage: at, totalPages: 2, totalCount: 2 } };
      },
      '/api/categories': categories,
      '/api/brands': [dollar],
    });
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
    // Fake time moves in small steps until the second page is asked for (the list's end is near).
    for (let step = 0; step < 40 && !listUrls(urls).some((url) => url.searchParams.get('page') === '2'); step += 1) {
      await act(async () => jest.advanceTimersByTime(5));
    }
    expect(listUrls(urls).some((url) => url.searchParams.get('page') === '2')).toBe(true);
    await act(async () => jest.advanceTimersByTime(250));
    expect(screen.queryByTestId('list-next-page')).toBeNull();
    // The products shown so far stay counted while the next page loads, as on the website.
    expect(screen.getByText('Showing 1 product')).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTime(60));
    expect(screen.getByTestId('list-next-page')).toBeOnTheScreen();
    expect(screen.getByLabelText('Loading more products')).toBeOnTheScreen();
    await act(async () => answer());
    await act(async () => jest.advanceTimersByTime(10));
    expect(screen.queryByTestId('list-next-page')).toBeNull();
    expect(screen.getByTestId(`product-card-${geometryBox.id}`)).toBeOnTheScreen();
    expect(screen.getByText('Showing 2 products')).toBeOnTheScreen();
  } finally {
    jest.useRealTimers();
  }
});

test("a next page that fails: the website's message with Try again, not asked again by the list's end", async () => {
  jest.useFakeTimers();
  try {
    let fail = true;
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    const urls = serveApi({
      '/api/products': async (url: URL) => {
        const at = Number(url.searchParams.get('page'));
        if (at === 2 && fail) return reply(500, { error: 'Internal Server Error' });
        if (at === 2) await held;
        return { products: at === 2 ? [geometryBox] : [notebook], pagination: { currentPage: at, totalPages: 2, totalCount: 2 } };
      },
      '/api/categories': categories,
      '/api/brands': [dollar],
    });
    const secondPages = () => listUrls(urls).filter((url) => url.searchParams.get('page') === '2').length;
    await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
    for (let step = 0; step < 40 && secondPages() === 0; step += 1) {
      await act(async () => jest.advanceTimersByTime(5));
    }
    const message = 'Something went wrong on our end while trying to load more products. Please try again in a moment.';
    expect(await screen.findByText(message)).toBeOnTheScreen();
    // A failing server isn't asked over and over: not as time passes, not when the list is scrolled.
    await act(async () => jest.advanceTimersByTime(20_000));
    const end = { contentOffset: { x: 0, y: 400 }, contentSize: { width: 400, height: 900 }, layoutMeasurement: { width: 400, height: 900 } };
    await act(async () => fireEvent.scroll(screen.getByTestId('product-list'), { nativeEvent: end }));
    await act(async () => jest.advanceTimersByTime(100));
    expect(secondPages()).toBe(1);
    expect(screen.getByText(message)).toBeOnTheScreen();
    // Try again asks once more: the old message goes at once, and the spinner still waits its 300 ms.
    fail = false;
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Try again' })));
    // (The query's news reaches the screen on a 0 ms timer.)
    await act(async () => jest.advanceTimersByTime(10));
    expect(secondPages()).toBe(2);
    expect(screen.queryByText(message)).toBeNull();
    expect(screen.queryByTestId('list-next-page')).toBeNull();
    await act(async () => jest.advanceTimersByTime(300));
    expect(screen.getByTestId('list-next-page')).toBeOnTheScreen();
    await act(async () => answer());
    await act(async () => jest.advanceTimersByTime(10));
    expect(screen.getByTestId(`product-card-${geometryBox.id}`)).toBeOnTheScreen();
    expect(screen.getByText('Showing 2 products')).toBeOnTheScreen();
  } finally {
    jest.useRealTimers();
  }
});

// TEST_PLAN "Screen states", for every list: all products, a category's and a brand's.
describe('the first page, on every list', () => {
  const lists: [string, ListPage][] = [
    ['all products', { kind: 'all' }],
    ['a category', { kind: 'category', category: categories[0] }],
    ['a brand', { kind: 'brand', brand: { ...dollar, categories: [] } }],
  ];

  test.each(lists)('%s: the skeleton while it loads, and no count', async (_, listPage) => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    serveApi({
      '/api/products': async () => {
        await held;
        return page([notebook]);
      },
      '/api/categories': categories,
      '/api/brands': [dollar],
    });
    try {
      await renderWithProviders(<ProductList page={listPage} />);
      expect(screen.getByTestId('list-loading')).toBeOnTheScreen();
      expect(screen.queryByText(/^Showing/)).toBeNull();
      await act(async () => answer());
      expect(await screen.findByText('Showing 1 product')).toBeOnTheScreen();
      expect(screen.queryByTestId('list-loading')).toBeNull();
    } finally {
      answer();
    }
  });

  test.each(lists)("%s: a 500 gives the website's message with Try again, which asks again", async (_, listPage) => {
    let calls = 0;
    const urls = serveApi({
      '/api/products': () => (calls++ === 0 ? reply(500, { error: 'Internal Server Error' }) : page([notebook])),
      '/api/categories': categories,
      '/api/brands': [dollar],
    });
    await renderWithProviders(<ProductList page={listPage} />);
    expect(await screen.findByText('Something went wrong on our end while trying to load the products. Please try again in a moment.')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Showing 1 product')).toBeOnTheScreen();
    expect(listUrls(urls)).toHaveLength(2);
  });
});

describe('what VoiceOver and TalkBack are told', () => {
  const said = watchAnnouncements();

  test('a bad price is said on each Apply; the category gone is the list’s content; closed, the sheet forgets it', async () => {
    // The sheets' modals as the Jest mock draws them, kept to close the Filters one as the phone does.
    type Modal = { props: { onDismiss?: () => void; children: { props?: { testID?: string } }[] } };
    const { BottomSheetModal } = jest.requireMock<{ BottomSheetModal: { prototype: { render(this: Modal): unknown } } }>('@gorhom/bottom-sheet');
    const draw = BottomSheetModal.prototype.render;
    const modals = new Set<Modal>();
    const render = jest.spyOn(BottomSheetModal.prototype, 'render').mockImplementation(function (this: Modal) {
      modals.add(this);
      return draw.call(this);
    });
    const filtersModal = () => [...modals].find((modal) => modal.props.children[0]?.props?.testID === 'filters-sheet')!;
    try {
      mockParams = { category: 'Nope' };
      serveApi({ '/api/products': page([notebook]), '/api/categories': categories, '/api/brands': [dollar] });
      await renderWithProviders(<ProductList page={{ kind: 'all' }} />);
      await screen.findByText('The category “Nope” is no longer available. Showing all products.');
      await screen.findByText('Showing 1 product');
      await settleAnnouncements();
      expect(said()).toEqual([]);
      await userEvent.type(screen.getByLabelText('Lowest price'), 'abc');
      await userEvent.press(screen.getByRole('button', { name: 'Apply' }));
      await settleAnnouncements();
      await userEvent.press(screen.getByRole('button', { name: 'Apply' }));
      await settleAnnouncements();
      expect(said()).toEqual([PRICE_HINT, PRICE_HINT]);
      expect(screen.getByRole('alert')).toHaveTextContent(PRICE_HINT);
      await act(async () => filtersModal().props.onDismiss!());
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.getByText(PRICE_HINT)).toBeOnTheScreen();
    } finally {
      render.mockRestore();
    }
  });
});
