// What the query cache keeps on the phone, and for how long (NON_FUNCTIONAL "What is cached, and for
// how long"). Each query key starts with its family; only the families below are saved.
//
// | Family        | Fresh for | Kept for | Cap                          |
// | categories    | 1 h       | 7 days   | whole list                   |
// | brands, brand | 1 h       | 7 days   | whole list                   |
// | featured      | 5 min     | 3 days   | one page (Home)              |
// | list          | 5 min     | 3 days   | first page of 20 newest lists|
// | product       | 10 min    | 7 days   | 200 newest products          |
// | related       | 10 min    | 3 days   | with its product (200)       |
// | settings,     | 1 min     | 3 days   | one (display only)           |
// | store-hours   |           |          |                              |
// | orders        | 1 min     | 3 days   | the last 20 (two pages)      |
// | my-order      | 1 min     | 3 days   | 20 newest order details      |
// The customer's orders are saved only while logged in: logging out removes them (src/auth/accountData.ts).
// Ordering status, quotes, places and payments are never saved. The keep times count when the cache is
// read back too (src/offline/queryClient.ts), so a cache left unused returns without what has expired.
// The saved cache stays under 5 MB: lists go first (oldest first), then products, each with its related
// list. Pages 2+ of a list are memory only.
import type { PersistedClient } from '@tanstack/react-query-persist-client';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export interface FamilyPolicy {
  staleTime: number;
  /** How long it is kept, in memory (gcTime) and saved. */
  keep: number;
  /** At most this many queries of the family are saved (newest first). */
  cap?: number;
}

export const FAMILIES = {
  categories: { staleTime: HOUR, keep: 7 * DAY },
  brands: { staleTime: HOUR, keep: 7 * DAY },
  brand: { staleTime: HOUR, keep: 7 * DAY },
  featured: { staleTime: 5 * MINUTE, keep: 3 * DAY },
  list: { staleTime: 5 * MINUTE, keep: 3 * DAY, cap: 20 },
  product: { staleTime: 10 * MINUTE, keep: 7 * DAY, cap: 200 },
  related: { staleTime: 10 * MINUTE, keep: 3 * DAY, cap: 200 },
  settings: { staleTime: MINUTE, keep: 3 * DAY },
  'store-hours': { staleTime: MINUTE, keep: 3 * DAY },
  orders: { staleTime: MINUTE, keep: 3 * DAY, cap: 1 },
  'my-order': { staleTime: MINUTE, keep: 3 * DAY, cap: 20 },
} as const satisfies Record<string, FamilyPolicy>;

export type Family = keyof typeof FAMILIES;

/** Saved families, in the order they give way when the 5 MB cap is reached. */
export const EVICTION_ORDER: Family[] = [
  'list',
  'product',
  'related',
  'featured',
  'brand',
  'brands',
  'store-hours',
  'settings',
  'categories',
  'my-order',
  'orders',
];

export function familyOf(queryKey: readonly unknown[]): Family | null {
  const [first] = queryKey;
  return typeof first === 'string' && first in FAMILIES ? (first as Family) : null;
}

type DehydratedQuery = PersistedClient['clientState']['queries'][number];

/** An infinite list keeps its first `count` pages only. */
function firstPages(query: DehydratedQuery, count: number): DehydratedQuery {
  const data = query.state.data as { pages?: unknown[]; pageParams?: unknown[] } | undefined;
  if (!data || !Array.isArray(data.pages) || data.pages.length <= count) return query;
  return {
    ...query,
    state: { ...query.state, data: { pages: data.pages.slice(0, count), pageParams: (data.pageParams ?? []).slice(0, count) } },
  };
}

/** Pages saved of an infinite list: a product list's first (20 products), My orders' first two (20 orders). */
const SAVED_PAGES: Partial<Record<Family, number>> = { list: 1, orders: 2 };

/** The size of a string once stored (UTF-8 bytes). */
export function byteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

/** The product a product query holds (its key is the link, a slug or an id; its data has the id). */
function productIdOf(query: DehydratedQuery): unknown {
  return (query.state.data as { id?: unknown } | undefined)?.id;
}

/**
 * The queries to save: only saved families, none older than their family keeps them, lists cut to
 * their saved pages, each family within its cap (newest first), and a product's related list only
 * with that product.
 */
export function prune(queries: readonly DehydratedQuery[], now = Date.now()): DehydratedQuery[] {
  const kept: DehydratedQuery[] = [];
  const counts = new Map<Family, number>();
  const newestFirst = [...queries].sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt);
  for (const query of newestFirst) {
    const family = familyOf(query.queryKey);
    if (!family) continue;
    const policy: FamilyPolicy = FAMILIES[family];
    if (now - query.state.dataUpdatedAt > policy.keep) continue;
    const count = counts.get(family) ?? 0;
    if (policy.cap !== undefined && count >= policy.cap) continue;
    counts.set(family, count + 1);
    const pages = SAVED_PAGES[family];
    kept.push(pages ? firstPages(query, pages) : query);
  }
  const products = new Set(kept.filter((query) => familyOf(query.queryKey) === 'product').map(productIdOf));
  return kept.filter((query) => familyOf(query.queryKey) !== 'related' || products.has(query.queryKey[1]));
}

/**
 * The saved cache as text, within `maxBytes`: lists give way first (oldest first), then products, each
 * with its related list once no other key holds that product, and so on (EVICTION_ORDER).
 */
export function serializeWithinCap(client: PersistedClient, maxBytes: number, now = Date.now()): string {
  const queries = prune(client.clientState.queries, now);
  const encode = (list: DehydratedQuery[]) => JSON.stringify({ ...client, clientState: { ...client.clientState, queries: list } });
  const whole = encode(queries);
  let total = byteLength(whole);
  if (total <= maxBytes) return whole;

  // Over the cap. Each query is measured once, and the text's size worked out as queries leave (each
  // query, and one comma between two), rather than the whole cache encoded again after each one.
  const sizes = new Map(queries.map((query) => [query, byteLength(JSON.stringify(query))]));
  const removed = new Set<DehydratedQuery>();
  let count = queries.length;
  const remove = (query: DehydratedQuery) => {
    if (removed.has(query)) return;
    removed.add(query);
    count -= 1;
    total -= sizes.get(query)! + (count > 0 ? 1 : 0);
  };
  // Once the worked-out size fits, the text itself is measured. Were the worked-out size ever too low,
  // that text would be refused, and so would each one after it until one really fits.
  const fitted = (): string | null => {
    if (total > maxBytes) return null;
    const text = encode(queries.filter((query) => !removed.has(query)));
    return byteLength(text) <= maxBytes ? text : null;
  };

  // A product can be saved under two keys (its slug and its id): its related list goes with the last.
  const related = new Map(queries.filter((query) => familyOf(query.queryKey) === 'related').map((query) => [query.queryKey[1], query]));
  const keysOfProduct = new Map<unknown, number>();
  for (const query of queries) {
    if (familyOf(query.queryKey) === 'product') keysOfProduct.set(productIdOf(query), (keysOfProduct.get(productIdOf(query)) ?? 0) + 1);
  }

  for (const family of EVICTION_ORDER) {
    const oldestFirst = queries.filter((query) => familyOf(query.queryKey) === family).sort((a, b) => a.state.dataUpdatedAt - b.state.dataUpdatedAt);
    for (const query of oldestFirst) {
      if (removed.has(query)) continue;
      remove(query);
      if (family === 'product') {
        const id = productIdOf(query);
        const left = (keysOfProduct.get(id) ?? 1) - 1;
        keysOfProduct.set(id, left);
        const list = related.get(id);
        if (left === 0 && list) remove(list);
      }
      const text = fitted();
      if (text !== null) return text;
    }
  }
  return encode([]);
}
