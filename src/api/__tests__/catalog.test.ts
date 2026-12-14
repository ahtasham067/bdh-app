import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';

import { ApiError } from '../errors';
import { fetchBrand, fetchProduct, fetchProducts, fetchProductsByIds, fetchRelated, fetchSuggestions } from '../catalog';
import { listQuery, queryKeys, useProduct } from '../queries';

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

// The website's product page: by slug first, then by id when that finds nothing (app/products/[id]/page.tsx).
describe('a product link is looked up by slug first', () => {
  const paths = () => fetchMock.mock.calls.map(([request]) => new URL(request.url).pathname);
  const pen = { id: 12, name: 'Blue Pen', slug: 'blue-pen', price: '50.0', inStock: true };

  test('a slug: one request, by slug, with its sizes', async () => {
    fetchMock.mockResolvedValueOnce(json(200, pen));
    await expect(fetchProduct('blue-pen')).resolves.toMatchObject({ id: 12 });
    expect(paths()).toEqual(['/api/products/by-slug/blue-pen']);
    expect(lastUrl().searchParams.get('include_sizes')).toBe('true');
  });

  test('a number no slug matches: then by id', async () => {
    fetchMock.mockResolvedValueOnce(json(404, { error: 'Product not found' })).mockResolvedValueOnce(json(200, pen));
    await expect(fetchProduct('12')).resolves.toMatchObject({ slug: 'blue-pen' });
    expect(paths()).toEqual(['/api/products/by-slug/12', '/api/products/12']);
  });

  test('a slug made of digits: found by slug, no id request', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { ...pen, slug: '2024' }));
    await expect(fetchProduct('2024')).resolves.toMatchObject({ slug: '2024' });
    expect(paths()).toEqual(['/api/products/by-slug/2024']);
  });

  test('any other failure is that failure: no id request', async () => {
    fetchMock.mockResolvedValueOnce(json(500, { error: 'Server error' }));
    await expect(fetchProduct('12')).rejects.toMatchObject({ status: 500 });
    expect(paths()).toEqual(['/api/products/by-slug/12']);
  });

  test('a 404 for a word, or a number too big for an id: the 404, no id request', async () => {
    fetchMock.mockImplementation(async () => json(404, { error: 'Product not found' }));
    await expect(fetchProduct('gone')).rejects.toBeInstanceOf(ApiError);
    await expect(fetchProduct('99999999999999999999')).rejects.toMatchObject({ status: 404 });
    expect(paths()).toEqual(['/api/products/by-slug/gone', '/api/products/by-slug/99999999999999999999']);
  });

  test('a product found by its id is kept under its slug too (where the cards link it, offline)', async () => {
    fetchMock.mockResolvedValueOnce(json(404, { error: 'Product not found' })).mockResolvedValueOnce(json(200, pen));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);
    const { result, unmount } = await renderHook(() => useProduct('12'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.getQueryData(queryKeys.product('blue-pen'))).toMatchObject({ id: 12 });
    await unmount();
    client.clear();
  });
});
