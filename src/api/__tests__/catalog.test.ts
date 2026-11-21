import { fetchBrand, fetchProducts, fetchProductsByIds, fetchRelated, fetchSuggestions } from '../catalog';
import { listQuery, queryKeys } from '../queries';

jest.mock('@/observability/sentry', () => ({ addApiBreadcrumb: jest.fn() }));

const fetchMock = jest.fn<Promise<Response>, [Request]>();
global.fetch = fetchMock as unknown as typeof fetch;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const lastUrl = () => new URL(fetchMock.mock.calls.at(-1)![0].url);

beforeEach(() => fetchMock.mockReset());

test('a list asks for 20 products with sizes and only the filters set', async () => {
  fetchMock.mockResolvedValueOnce(
    json(200, { products: [{ id: 1, name: 'Pen', price: '10.0', inStock: true }], pagination: { currentPage: 1, totalPages: 3, totalCount: 41 } }),
  );
  const page = await fetchProducts({ category: 'Pens', brand: 'dollar', search: 'blue', sort: 'price_asc', minPrice: 10 });
  const url = lastUrl();
  expect(url.pathname).toBe('/api/products');
  expect(Object.fromEntries(url.searchParams)).toEqual({
    page: '1',
    perPage: '20',
    include_sizes: 'true',
    category: 'Pens',
    brand: 'dollar',
    search: 'blue',
    sort: 'price_asc',
    minPrice: '10',
  });
  expect(page.pagination).toEqual({ currentPage: 1, totalPages: 3, totalCount: 41, perPage: 20 });
});

test('the wishlist asks for its products by id, at most 100', async () => {
  fetchMock.mockResolvedValueOnce(json(200, { products: [], pagination: {} }));
  await fetchProductsByIds(Array.from({ length: 120 }, (_, i) => i + 1));
  expect(lastUrl().searchParams.get('ids')!.split(',')).toHaveLength(100);
  expect(await fetchProductsByIds([])).toEqual([]);
});

test('suggestions keep to the "Search in" choice and always have both lists', async () => {
  fetchMock.mockResolvedValueOnce(json(200, { success: true, products: [{ id: 1, name: 'Pen' }] }));
  const result = await fetchSuggestions({ q: 'pen', brand: 'dollar' });
  expect(Object.fromEntries(lastUrl().searchParams)).toEqual({ q: 'pen', limit: '8', brand: 'dollar' });
  expect(result).toEqual({ products: [{ id: 1, name: 'Pen' }], brands: [] });
});

test('a brand always has its categories; related products are optional', async () => {
  fetchMock.mockResolvedValueOnce(json(200, { id: 1, name: 'Dollar', slug: 'dollar', productCount: 3 }));
  expect((await fetchBrand('dollar')).categories).toEqual([]);
  fetchMock.mockResolvedValueOnce(json(200, { success: true }));
  expect(await fetchRelated(7)).toEqual([]);
});

test('equal lists share one key, whatever their empty filters', () => {
  expect(listQuery({ category: '', brand: undefined, search: 'pen', minPrice: undefined })).toEqual({ search: 'pen' });
  expect(queryKeys.list({ search: 'pen', category: '' })).toEqual(queryKeys.list({ search: 'pen' }));
});
