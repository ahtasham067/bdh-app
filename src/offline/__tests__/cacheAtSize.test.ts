// The saved cache at full size, through the app's own path (TEST_PLAN "Cache limits"; NON_FUNCTIONAL
// "What is cached, and for how long"): a client from createQueryClient, saved and read back with the
// app's persistOptions, on fake timers with the clock moved.
// - The persister writes 1 s after the first unsaved change (a trailing throttle held in the module's
//   one persister): every save is followed by advancing 1 s, and this file never clears its timers,
//   or nothing would be written again.
// - What was written is read as text from its store (createStore records the stores it makes), not
//   through persister.restoreClient(), which prunes it again as it reads.
import type { QueryClient } from '@tanstack/react-query';
import { persistQueryClientRestore, persistQueryClientSave, type PersistedClient } from '@tanstack/react-query-persist-client';
import { Image } from 'expo-image';

import type { CatalogProduct } from '@/api/catalog';
import { queryKeys } from '@/api/queries';
import { byteLength, EVICTION_ORDER, familyOf, prune, serializeWithinCap } from '@/offline/cachePolicy';
import { CACHE_SCHEMA_VERSION, createQueryClient, persistOptions, persister } from '@/offline/queryClient';

jest.mock('@/storage/kv', () => {
  const actual = jest.requireActual<typeof import('@/storage/kv')>('@/storage/kv');
  const stores = new Map<string, ReturnType<typeof actual.createStore>>();
  return {
    ...actual,
    createStore: (...args: Parameters<typeof actual.createStore>) => {
      const store = actual.createStore(...args);
      stores.set(args[0], store);
      return store;
    },
    __stores: stores,
  };
});
const { __stores: stores } = jest.requireMock('@/storage/kv') as { __stores: Map<string, { getString: (key: string) => string | undefined }> };

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const START = Date.parse('2026-12-01T09:00:00Z');
/** NON_FUNCTIONAL's cap for the saved cache (not the app's constant, so a change to it fails here). */
const FIVE_MB = 5 * 1024 * 1024;

type Query = PersistedClient['clientState']['queries'][number];

const slugOf = (index: number) => `product-${String(index).padStart(3, '0')}`;
const picture = (slug: string, n: number) => `https://res.cloudinary.com/bdh/image/upload/v1764579600/products/${slug}-${n}.jpg`;
const words = (length: number) => 'Ruled pages, a stitched spine and a cover that stands up to a school bag. '.repeat(Math.ceil(length / 74)).slice(0, length);

/** A product as the API sends its details: 5 pictures, 3 sizes, 5 colours and a description. */
function product(index: number, description = 600): CatalogProduct {
  const slug = slugOf(index);
  return {
    id: 1000 + index,
    name: `Product ${index}`,
    slug,
    category: 'Stationery',
    categoryId: 3,
    price: '450.0',
    sellingPrice: '450.0',
    discountedPrice: '405.0',
    discountPercentage: '10.0',
    savingsAmount: '45.0',
    hasDiscount: true,
    stock: 25,
    trackStockQuantity: true,
    inStock: true,
    featured: false,
    priceRange: null,
    brand: { id: 7, name: 'Dollar', slug: 'dollar' },
    description: words(description),
    image: picture(slug, 1),
    images: [1, 2, 3, 4, 5].map((n) => ({ id: index * 10 + n, url: picture(slug, n), isCover: n === 1 })),
    sizes: ['A5', 'A4', 'B5'].map((sizeName, n) => ({ id: index * 10 + n, sizeName, price: `${450 + n * 35}.0`, stock: 8, status: 'active' })),
    colors: ['Red', 'Blue', 'Green', 'Black', 'Yellow'].map((name, n) => ({ name, hex: ['#B23A2E', '#2F5BB7', '#2E7D4F', '#1F1F1F', '#E8B730'][n] })),
  } as CatalogProduct;
}

/** A card as lists and related products send it (no description, the cover only). */
const card = (index: number): CatalogProduct => {
  const { description: _description, images: _images, sizes: _sizes, colors: _colors, ...rest } = product(index) as CatalogProduct & { sizes?: unknown };
  return rest as CatalogProduct;
};

const brands = Array.from({ length: 100 }, (_, n) => ({
  id: n + 1,
  name: `Brand ${String(n + 1).padStart(3, '0')}`,
  slug: `brand-${n + 1}`,
  description: 'Pens, pencils and notebooks for school and the office.',
  productCount: 12,
  image: `https://res.cloudinary.com/bdh/image/upload/v1764579600/brands/brand-${n + 1}.png`,
  categories: [],
}));
const categories = Array.from({ length: 12 }, (_, n) => ({ id: n + 1, name: `Category ${n + 1}`, description: null }));

/** Opens `count` products one minute apart from `from`, each with its related list of 8 cards. */
function openProducts(client: QueryClient, count: number, description = 600, from = START) {
  for (let index = 1; index <= count; index += 1) {
    jest.setSystemTime(from + index * MINUTE);
    client.setQueryData(queryKeys.product(slugOf(index)), product(index, description));
    client.setQueryData(
      queryKeys.related(1000 + index),
      Array.from({ length: 8 }, (_, n) => card(index + n + 1)),
    );
  }
}

async function save(client: QueryClient, buster = CACHE_SCHEMA_VERSION) {
  await persistQueryClientSave({ queryClient: client, persister, buster, dehydrateOptions: persistOptions.dehydrateOptions });
  await jest.advanceTimersByTimeAsync(1000);
}

/** The saved cache as it was written: the text in the query-cache store (null when there is none). */
function savedText(): string | null {
  return stores.get('query-cache')?.getString('query-cache') ?? null;
}
const savedQueries = () => (JSON.parse(savedText()!) as PersistedClient).clientState.queries;

async function restoreInto(client: QueryClient) {
  await persistQueryClientRestore({ queryClient: client, persister, maxAge: persistOptions.maxAge, buster: persistOptions.buster });
}

const keysOf = (family: string, queries: Query[]) => queries.filter((query) => familyOf(query.queryKey) === family).map((query) => query.queryKey);
const clients: QueryClient[] = [];
const newClient = () => {
  const client = createQueryClient();
  clients.push(client);
  return client;
};

let clearDiskCache: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers({ now: START });
  clearDiskCache = jest.spyOn(Image, 'clearDiskCache').mockResolvedValue(true);
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
  clearDiskCache.mockRestore();
  jest.useRealTimers();
});

test('100 brands and 250 products: under 5 MB, the 200 newest products saved with their related lists', async () => {
  const client = newClient();
  client.setQueryData(queryKeys.brands(), brands);
  openProducts(client, 250);
  await save(client);
  expect(byteLength(savedText()!)).toBeLessThanOrEqual(FIVE_MB);
  const queries = savedQueries();
  // The 200 newest products (51 to 250), each with its related list; the 50 oldest are gone with theirs.
  expect(
    keysOf('product', queries)
      .map((key) => key[1])
      .sort(),
  ).toEqual(Array.from({ length: 200 }, (_, n) => slugOf(n + 51)).sort());
  expect(
    keysOf('related', queries)
      .map((key) => key[1])
      .sort(),
  ).toEqual(Array.from({ length: 200 }, (_, n) => 1000 + n + 51).sort());
  expect(queries.find((query) => familyOf(query.queryKey) === 'brands')?.state.data).toHaveLength(100);
});

test('products too large for 5 MB together: the lists go first, then the oldest products with their related lists', async () => {
  const client = newClient();
  jest.setSystemTime(START - DAY);
  client.setQueryData(queryKeys.categories(), categories);
  client.setQueryData(queryKeys.brands(), brands);
  for (let n = 0; n < 20; n += 1) {
    client.setQueryData(queryKeys.list({ search: `term ${n}` }), {
      pages: [{ products: Array.from({ length: 20 }, (_, i) => card(i + n)), pagination: { currentPage: 1, totalPages: 3 } }],
      pageParams: [1],
    });
  }
  // Opened after the lists, so a list's age doesn't decide: lists always go before products.
  openProducts(client, 200, 30_000);
  const stringify = jest.spyOn(JSON, 'stringify');
  try {
    await save(client);
    // The whole cache is encoded at most twice while it is written, however many queries give way.
    expect(stringify.mock.calls.filter(([value]) => typeof value === 'object' && value !== null && 'clientState' in value).length).toBeLessThanOrEqual(2);
  } finally {
    stringify.mockRestore();
  }
  const size = byteLength(savedText()!);
  expect(size).toBeLessThanOrEqual(FIVE_MB);
  expect(size).toBeGreaterThan(FIVE_MB - 40_000);
  const queries = savedQueries();
  expect(keysOf('list', queries)).toEqual([]);
  const products = keysOf('product', queries).map((key) => Number(String(key[1]).slice('product-'.length)));
  expect(products.length).toBeGreaterThan(100);
  expect(products.length).toBeLessThan(200);
  // The newest stay: from some product on, every one up to the last.
  const oldestKept = Math.min(...products);
  expect(products.sort((a, b) => a - b)).toEqual(Array.from({ length: 200 - oldestKept + 1 }, (_, n) => oldestKept + n));
  // Each product that stayed kept its related list, and none of the others' is left.
  expect(
    keysOf('related', queries)
      .map((key) => Number(key[1]) - 1000)
      .sort((a, b) => a - b),
  ).toEqual(products);
  expect(queries.find((query) => familyOf(query.queryKey) === 'brands')?.state.data).toHaveLength(100);
  expect(queries.find((query) => familyOf(query.queryKey) === 'categories')?.state.data).toHaveLength(12);
});

/**
 * Every text the cap can give, in order: all the queries, then one query fewer at a time (a product with
 * its related list once no other key holds it), the whole text measured each time, as the cap first did.
 */
function oneAtATime(client: PersistedClient, now: number): string[] {
  const queries = prune(client.clientState.queries, now);
  const encode = (list: Query[]) => JSON.stringify({ ...client, clientState: { ...client.clientState, queries: list } });
  const idOf = (query: Query) => (query.state.data as { id?: unknown } | undefined)?.id;
  let left = [...queries];
  const texts = [encode(left)];
  for (const family of EVICTION_ORDER) {
    const oldestFirst = queries.filter((query) => familyOf(query.queryKey) === family).sort((a, b) => a.state.dataUpdatedAt - b.state.dataUpdatedAt);
    for (const query of oldestFirst) {
      if (!left.includes(query)) continue;
      left = left.filter((other) => other !== query);
      if (family === 'product' && !left.some((other) => familyOf(other.queryKey) === 'product' && idOf(other) === idOf(query))) {
        left = left.filter((other) => !(familyOf(other.queryKey) === 'related' && other.queryKey[1] === idOf(query)));
      }
      texts.push(encode(left));
    }
  }
  return texts;
}

test('the cap gives the text that removing one query at a time gives, at each size it can give and a byte under', async () => {
  const client = newClient();
  client.setQueryData(queryKeys.categories(), categories);
  client.setQueryData(queryKeys.brands(), brands.slice(0, 20));
  client.setQueryData(queryKeys.featured(), [card(1), card(2)]);
  for (let n = 0; n < 4; n += 1) {
    client.setQueryData(queryKeys.list({ search: `t${n}` }), {
      pages: [{ products: [card(n), card(n + 1)], pagination: { currentPage: 1, totalPages: 1 } }],
      pageParams: [1],
    });
  }
  openProducts(client, 30, 1500);
  // The same product under its id as well (a link by id): its related list stays until both are gone.
  client.setQueryData(queryKeys.product('1012'), product(12, 1500));
  const now = Date.now();
  const queries = client
    .getQueryCache()
    .getAll()
    .map((query) => ({ queryKey: query.queryKey, queryHash: query.queryHash, state: query.state }) as Query);
  const dehydrated: PersistedClient = { timestamp: now, buster: CACHE_SCHEMA_VERSION, clientState: { mutations: [], queries } };
  const texts = oneAtATime(dehydrated, now);
  const sizes = texts.map(byteLength);
  // All, then 4 lists, 31 product keys (each with its related list but the first of the product held
  // twice), featured, the brands and the categories: a product and its list leave in one step.
  expect(texts).toHaveLength(1 + 4 + 31 + 3);
  const stringify = jest.spyOn(JSON, 'stringify');
  const wholeCacheEncodes = () => stringify.mock.calls.filter(([value]) => typeof value === 'object' && value !== null && 'clientState' in value).length;
  try {
    for (const cap of [...sizes, ...sizes.map((size) => size - 1)]) {
      const before = wholeCacheEncodes();
      const text = serializeWithinCap(dehydrated, cap, now);
      expect(text).toBe(texts.find((candidate) => byteLength(candidate) <= cap) ?? texts[texts.length - 1]);
      expect(wholeCacheEncodes() - before).toBeLessThanOrEqual(2);
    }
  } finally {
    stringify.mockRestore();
  }
  // And the related list of the product held twice goes only with the second of its keys.
  for (const text of texts) {
    const kept = (JSON.parse(text) as PersistedClient).clientState.queries;
    const has1012 = kept.some((query) => familyOf(query.queryKey) === 'product' && (query.state.data as { id: number }).id === 1012);
    expect(kept.some((query) => familyOf(query.queryKey) === 'related' && query.queryKey[1] === 1012)).toBe(has1012);
  }
});

/** A cache with every saved family, each loaded a few minutes before it is saved. */
async function saveEveryFamily(buster = CACHE_SCHEMA_VERSION) {
  const client = newClient();
  jest.setSystemTime(START + DAY);
  client.setQueryData(queryKeys.categories(), categories);
  client.setQueryData(queryKeys.brands(), brands);
  client.setQueryData(queryKeys.brand('dollar'), { ...brands[0], categories: [] });
  client.setQueryData(queryKeys.featured(), [card(1)]);
  client.setQueryData(queryKeys.list({}), { pages: [{ products: [card(1)], pagination: { currentPage: 1, totalPages: 1 } }], pageParams: [1] });
  client.setQueryData(queryKeys.settings(), { freeDeliveryThreshold: 5000 });
  client.setQueryData(queryKeys.storeHours(), []);
  client.setQueryData(['orders'], { pages: [{ orders: [], pagination: { currentPage: 1, totalPages: 1 } }], pageParams: [1] });
  client.setQueryData(['my-order', '128'], { id: 128 });
  openProducts(client, 3, 600, START + DAY);
  await save(client, buster);
  return Date.now();
}

const families = (client: QueryClient) =>
  [
    ...new Set(
      client
        .getQueryCache()
        .getAll()
        .map((query) => String(query.queryKey[0])),
    ),
  ].sort();

test('read back 6 days later: the 7-day families are back, the 3-day ones are not; the pictures stay', async () => {
  const savedAt = await saveEveryFamily();
  jest.setSystemTime(savedAt + 6 * DAY);
  const restored = newClient();
  await restoreInto(restored);
  expect(families(restored)).toEqual(['brand', 'brands', 'categories', 'product']);
  expect(restored.getQueryData(queryKeys.product(slugOf(3)))).toMatchObject({ id: 1003 });
  expect(savedText()).not.toBeNull();
  expect(clearDiskCache).not.toHaveBeenCalled();
});

test('read back 29 days later: nothing comes back, the text stays until the next write, the pictures stay', async () => {
  const savedAt = await saveEveryFamily();
  jest.setSystemTime(savedAt + 29 * DAY);
  const restored = newClient();
  await restoreInto(restored);
  expect(families(restored)).toEqual([]);
  expect(clearDiskCache).not.toHaveBeenCalled();
  expect(savedText()).not.toBeNull();
});

test('read back 31 days later: nothing comes back, the text is removed and the pictures are emptied', async () => {
  const savedAt = await saveEveryFamily();
  jest.setSystemTime(savedAt + 31 * DAY);
  const restored = newClient();
  await restoreInto(restored);
  expect(families(restored)).toEqual([]);
  expect(clearDiskCache).toHaveBeenCalledTimes(1);
  expect(savedText()).toBeNull();
});

test('saved by another cache schema: nothing comes back, the text is removed and the pictures are emptied', async () => {
  await saveEveryFamily('0');
  const restored = newClient();
  await restoreInto(restored);
  expect(families(restored)).toEqual([]);
  expect(clearDiskCache).toHaveBeenCalledTimes(1);
  clearDiskCache.mockClear();
  expect(savedText()).toBeNull();
});
