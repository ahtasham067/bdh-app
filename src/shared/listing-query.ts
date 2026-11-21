// Vendored from bdh lib/listing-query.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// What a product list's address holds (added with the scoped search): the search text (`?search=`),
// the brand (`?brand=<slug>`) and the category (the page's own path, /categories/<slug>; on a brand's
// page `?category=<name>`). Read here, checked, by the server pages and the browser alike, and built
// back into links, so a list can be linked to, reloaded and gone back to. A value that isn't one of
// these is ignored, never passed on as it came.

import { brandPath, type BrandSummary } from '@/lib/brands';
import { categoryPath } from '@/lib/categories';

/** The product list with no category. */
export const PRODUCTS_PATH = '/products';

/** Where "Clear filters" goes: every product, no category, brand or search. */
export const CLEAR_FILTERS_HREF = PRODUCTS_PATH;

/** The longest search a list takes; longer text is cut (nothing that long names a product). */
export const SEARCH_MAX = 100;

/** The longest brand slug (brands.slug's check constraint). */
const BRAND_SLUG_MAX = 100;

/** A query value as a server page (`string | string[]`) or the browser (`string | null`) has it. */
type QueryValue = unknown;

/** The value, or the first of repeated ones (`?search=a&search=b`); null for anything else. */
function firstText(value: QueryValue): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && typeof value[0] === 'string') return value[0];
  return null;
}

// Control characters (a NUL, a line break pasted into the address) are never part of a search.
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/g;

/**
 * The search text a list runs: trimmed, without control characters, at most SEARCH_MAX characters
 * (whole characters: an Urdu letter or an emoji is never cut in half); '' for none. It is only ever
 * sent on as a query parameter and shown as text, so quotes and angle brackets stay as typed.
 */
export function parseSearchTerm(value: QueryValue): string {
  const text = firstText(value);
  if (text === null) return '';
  return Array.from(text.replace(CONTROL_CHARACTERS, '').trim()).slice(0, SEARCH_MAX).join('').trim();
}

/** A brand slug as `?brand=` carries it: letters, marks, digits and dashes, lower case; else ''. */
export function parseBrandSlug(value: QueryValue): string {
  const text = firstText(value)?.trim().toLowerCase().normalize('NFC') ?? '';
  return text.length <= BRAND_SLUG_MAX && /^[\p{L}\p{M}\p{N}-]+$/u.test(text) ? text : '';
}

/** The brand `?brand=` names, when it is one of `options` with products on sale; else null (ignored). */
export function chosenBrand<T extends Pick<BrandSummary, 'slug' | 'productCount'>>(options: T[] | null | undefined, value: QueryValue): T | null {
  const slug = parseBrandSlug(value);
  if (!slug) return null;
  return options?.find((brand) => brand.slug === slug && brand.productCount > 0) ?? null;
}

/** A list's filters: a category (its name), a brand (its slug) and the search text. */
export interface ListingScope {
  category?: string | null;
  brand?: string | null;
  search?: string | null;
}

/** `path` with the given query values, each encoded; empty ones left out. */
function withQuery(path: string, entries: [string, string | null | undefined][]): string {
  const query = entries.filter((entry): entry is [string, string] => Boolean(entry[1])).map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  return query.length > 0 ? `${path}?${query.join('&')}` : path;
}

/**
 * The product list for these filters: the category's page (/categories/<slug>) or /products, with
 * `?brand=` and `?search=`. Every filter link of the list and category pages is built here, so a
 * choice keeps the others.
 */
export function productListHref({ category, brand, search }: ListingScope = {}): string {
  return withQuery(category ? categoryPath(category) : PRODUCTS_PATH, [
    ['brand', brand],
    ['search', search],
  ]);
}

/** A brand's page, narrowed to one of its categories and a search: "/brands/dollar?category=Pens&search=blue". */
export function brandPageHref(slug: string, { category, search }: Omit<ListingScope, 'brand'> = {}): string {
  return withQuery(brandPath(slug), [
    ['category', category],
    ['search', search],
  ]);
}

/** What the header search runs in: everything, one category (by name) or one brand (by slug). */
export type SearchScope = { kind: 'category'; name: string } | { kind: 'brand'; slug: string } | null;

/** The header's "Search in" value for a scope: "", "category:<name>" or "brand:<slug>". */
export function searchScopeValue(scope: SearchScope): string {
  if (scope?.kind === 'category') return `category:${scope.name}`;
  if (scope?.kind === 'brand') return `brand:${scope.slug}`;
  return '';
}

/** The scope a "Search in" value names; null (everything) for anything else. */
export function parseSearchScope(value: string): SearchScope {
  const colon = value.indexOf(':');
  if (colon < 0) return null;
  const kind = value.slice(0, colon);
  const rest = value.slice(colon + 1);
  if (kind === 'category' && rest.trim()) return { kind: 'category', name: rest };
  if (kind === 'brand') {
    const slug = parseBrandSlug(rest);
    return slug ? { kind: 'brand', slug } : null;
  }
  return null;
}

/** Where a header search goes: the category's page, the brand's page, or the whole list. */
export function scopedSearchHref(scope: SearchScope, term: string): string {
  if (scope?.kind === 'category') return productListHref({ category: scope.name, search: term });
  if (scope?.kind === 'brand') return brandPageHref(scope.slug, { search: term });
  return productListHref({ search: term });
}

/** The search suggestions' extra query for a scope (`&category=` or `&brand=`); '' for everything. */
export function searchScopeQuery(scope: SearchScope): string {
  if (scope?.kind === 'category') return `&category=${encodeURIComponent(scope.name)}`;
  if (scope?.kind === 'brand') return `&brand=${encodeURIComponent(scope.slug)}`;
  return '';
}
