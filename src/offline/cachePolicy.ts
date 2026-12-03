// What the query cache keeps on the phone, and for how long (NON_FUNCTIONAL "What is cached, and for
// how long"). Each query key starts with its family; only the families below are saved.
//
// | Family        | Fresh for | Kept for | Cap                          |
// | categories    | 1 h       | 7 days   | whole list                   |
// | brands, brand | 1 h       | 7 days   | whole list                   |
// | featured      | 5 min     | 3 days   | one page (Home)              |
// | list          | 5 min     | 3 days   | first page of 20 newest lists|
// | product       | 10 min    | 7 days   | 200 newest products          |
// | related       | 10 min    | 3 days   | with the products (200)      |
// | settings,     | 1 min     | 3 days   | one (display only)           |
// | store-hours   |           |          |                              |
// | orders        | 1 min     | 3 days   | the last 20 (two pages)      |
// | my-order      | 1 min     | 3 days   | 20 newest order details      |
// The customer's orders are saved only while logged in: logging out removes them (src/auth/accountData.ts).
// Ordering status, quotes, places and payments are never saved. The saved cache stays under 5 MB:
// lists go first (oldest first), then products. Pages 2+ of a list are memory only.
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
const EVICTION_ORDER: Family[] = ['list', 'product', 'related', 'featured', 'brand', 'brands', 'store-hours', 'settings', 'categories', 'my-order', 'orders'];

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

/**
 * The queries to save: only saved families, none older than their family keeps them, lists cut to
 * their saved pages, each family within its cap (newest first).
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
  return kept;
}

/** The saved cache as text, within `maxBytes`: lists give way first (oldest first), then products… */
export function serializeWithinCap(client: PersistedClient, maxBytes: number, now = Date.now()): string {
  const queries = prune(client.clientState.queries, now);
  const encode = (list: DehydratedQuery[]) => JSON.stringify({ ...client, clientState: { ...client.clientState, queries: list } });
  let text = encode(queries);
  if (byteLength(text) <= maxBytes) return text;
  const remaining = [...queries];
  for (const family of EVICTION_ORDER) {
    const oldestFirst = remaining.filter((query) => familyOf(query.queryKey) === family).sort((a, b) => a.state.dataUpdatedAt - b.state.dataUpdatedAt);
    for (const query of oldestFirst) {
      remaining.splice(remaining.indexOf(query), 1);
      text = encode(remaining);
      if (byteLength(text) <= maxBytes) return text;
    }
  }
  return encode([]);
}
