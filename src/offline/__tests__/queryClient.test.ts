import type { PersistedClient } from '@tanstack/react-query-persist-client';

import { ApiError } from '@/api/errors';
import { NetworkError } from '@/api/http';
import { prune, serializeWithinCap } from '../cachePolicy';
import { isOnline } from '../network';
import { CACHE_SCHEMA_VERSION, createQueryClient, deserializeCache, retryDelay, shouldPersist } from '../queryClient';

jest.mock('../pictureCache', () => ({ clearPictureCache: jest.fn(), configurePictureCache: jest.fn() }));
const { clearPictureCache } = jest.requireMock('../pictureCache') as { clearPictureCache: jest.Mock };

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;

type Query = PersistedClient['clientState']['queries'][number];

const query = (key: unknown[], updatedAt: number, data: unknown = 'x'): Query =>
  ({ queryKey: key, queryHash: JSON.stringify(key), state: { status: 'success', dataUpdatedAt: updatedAt, data } }) as unknown as Query;

const client = (queries: Query[], extra: Partial<PersistedClient> = {}): PersistedClient => ({
  timestamp: NOW,
  buster: CACHE_SCHEMA_VERSION,
  clientState: { mutations: [], queries },
  ...extra,
});

const keys = (queries: Query[]) => queries.map((item) => item.queryHash);

test('only the saved families are kept, each for its own time', () => {
  const kept = prune(
    [
      query(['categories'], NOW - 6 * DAY),
      query(['categories-old'], NOW),
      query(['ordering'], NOW),
      query(['suggestions', 'pen', {}], NOW),
      query(['list', {}], NOW - 4 * DAY),
      query(['product', 'pen'], NOW - 6 * DAY),
      query(['product', 'old'], NOW - 8 * DAY),
    ],
    NOW,
  );
  expect(keys(kept)).toEqual(['["categories"]', '["product","pen"]']);
});

test('a list keeps its first page only', () => {
  const pages = { pages: [{ n: 1 }, { n: 2 }, { n: 3 }], pageParams: [1, 2, 3] };
  const [list] = prune([query(['list', { category: 'Pens' }], NOW, pages)], NOW);
  expect(list.state.data).toEqual({ pages: [{ n: 1 }], pageParams: [1] });
});

test('at most 20 lists and 200 products are kept, the newest', () => {
  const lists = Array.from({ length: 25 }, (_, i) => query(['list', { search: `q${i}` }], NOW - i * 1000));
  const products = Array.from({ length: 210 }, (_, i) => query(['product', `p${i}`], NOW - i * 1000));
  const kept = prune([...lists, ...products], NOW);
  expect(kept.filter((item) => item.queryKey[0] === 'list')).toHaveLength(20);
  expect(kept.filter((item) => item.queryKey[0] === 'product')).toHaveLength(200);
  expect(keys(kept)).toContain('["list",{"search":"q0"}]');
  expect(keys(kept)).not.toContain('["list",{"search":"q24"}]');
});

// The table's "Related products … with its product": a related list whose product isn't saved (a product
// whose refresh answered 404 isn't, its earlier related list still is) is dead weight on its own.
test('a product’s related list is saved only with that product, under either of its keys', () => {
  const product = (slug: string, id: number, at: number) => query(['product', slug], at, { id, slug });
  const related = (id: number, at: number) => query(['related', id], at, []);
  const kept = keys(
    prune([product('pen', 1, NOW - 1000), related(1, NOW - 900), related(2, NOW - 800), product('2', 2, NOW - 700), related(3, NOW - 600)], NOW),
  );
  expect(kept).toEqual(['["product","2"]', '["related",2]', '["related",1]', '["product","pen"]']);
});

test('over the size cap, lists give way first (oldest first), then products', () => {
  const big = 'x'.repeat(400);
  const all = [
    query(['categories'], NOW - 3000, big),
    query(['product', 'a'], NOW - 2000, big),
    query(['list', { search: 'old' }], NOW - 5000, big),
    query(['list', { search: 'new' }], NOW - 1000, big),
  ];
  const fit = (max: number) => keys((JSON.parse(serializeWithinCap(client(all), max, NOW)) as PersistedClient).clientState.queries);
  // The cap each step needs: exactly the size of what should be left.
  const sizeOf = (left: Query[]) => serializeWithinCap(client(left), 1_000_000, NOW).length;
  const [categories, product, , newList] = all;
  expect(fit(sizeOf(all))).toHaveLength(4);
  expect(fit(sizeOf([newList, product, categories]))).toEqual(['["list",{"search":"new"}]', '["product","a"]', '["categories"]']);
  expect(fit(sizeOf([product, categories]))).toEqual(['["product","a"]', '["categories"]']);
  expect(fit(sizeOf([product, categories]) - 1)).toEqual(['["categories"]']);
});

test('the picture cache is emptied when the saved catalog is dropped', () => {
  deserializeCache(JSON.stringify(client([])), NOW + DAY);
  expect(clearPictureCache).not.toHaveBeenCalled();
  deserializeCache(JSON.stringify(client([])), NOW + 31 * DAY);
  expect(clearPictureCache).toHaveBeenCalledTimes(1);
  deserializeCache(JSON.stringify(client([], { buster: 'old' })), NOW);
  expect(clearPictureCache).toHaveBeenCalledTimes(2);
});

test('only successful queries of saved families are dehydrated', () => {
  expect(shouldPersist({ queryKey: ['product', 'pen'], state: { status: 'success' } } as never)).toBe(true);
  expect(shouldPersist({ queryKey: ['product', 'pen'], state: { status: 'error' } } as never)).toBe(false);
  expect(shouldPersist({ queryKey: ['ordering'], state: { status: 'success' } } as never)).toBe(false);
});

test('families get their fresh and kept times, also for restored queries', () => {
  const queryClient = createQueryClient();
  expect(queryClient.getQueryDefaults(['product', 'pen'])).toMatchObject({ staleTime: 10 * 60 * 1000, gcTime: 7 * DAY });
  expect(queryClient.getQueryDefaults(['list', {}])).toMatchObject({ staleTime: 5 * 60 * 1000, gcTime: 3 * DAY });
});

test('GETs retry twice with backoff, only when trying again can help', () => {
  const retry = createQueryClient().getDefaultOptions().queries?.retry as (count: number, error: unknown) => boolean;
  expect(retry(0, new NetworkError('offline'))).toBe(true);
  expect(retry(1, new ApiError({ status: 502, path: '/', body: null }))).toBe(true);
  expect(retry(2, new NetworkError('offline'))).toBe(false);
  expect(retry(0, new ApiError({ status: 429, path: '/', body: null }))).toBe(false);
  expect(retry(0, new ApiError({ status: 404, path: '/', body: null }))).toBe(false);
  expect([retryDelay(0), retryDelay(1)]).toEqual([1000, 3000]);
  expect(createQueryClient().getDefaultOptions().mutations?.retry).toBe(false);
});

test('online means connected and not known to be unreachable', () => {
  expect(isOnline({ isConnected: true, isInternetReachable: true })).toBe(true);
  expect(isOnline({ isConnected: true, isInternetReachable: null })).toBe(true);
  expect(isOnline({ isConnected: true, isInternetReachable: false })).toBe(false);
  expect(isOnline({ isConnected: false, isInternetReachable: null })).toBe(false);
});

test('My orders: the last 20 (two pages of 10) and 20 order details saved, 3 days', () => {
  const pages = { pages: ['p1', 'p2', 'p3'], pageParams: [1, 2, 3] };
  const details = Array.from({ length: 25 }, (_, at) => query(['my-order', String(at)], NOW - at * 1000));
  const kept = prune([query(['orders'], NOW, pages), ...details, query(['my-order', 'old'], NOW - 4 * DAY)], NOW);
  const [orders] = kept.filter((item) => item.queryKey[0] === 'orders');
  expect(orders.state.data).toEqual({ pages: ['p1', 'p2'], pageParams: [1, 2] });
  expect(kept.filter((item) => item.queryKey[0] === 'my-order')).toHaveLength(20);
  expect(keys(kept)).not.toContain(JSON.stringify(['my-order', 'old']));
});
