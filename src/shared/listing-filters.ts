// Vendored from bdh lib/listing-filters.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// The storefront's product list filters (added after the port), shared by the listing pages and the
// backend: a sort order and a price range. The price is the one a product's card shows (the view's
// listing_price: its cheapest variant, at its single price, else its pack price). Every page keeps the
// newest first until a customer picks another order, and an absent filter changes nothing, so the API
// answers exactly as before when none is sent.

export const LISTING_SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'name', label: 'Name: A to Z' },
] as const;

export type ListingSort = (typeof LISTING_SORTS)[number]['value'];

export const DEFAULT_SORT: ListingSort = 'newest';

/** The highest price a filter takes (₨10 crore): anything larger is a typo. */
export const PRICE_FILTER_MAX = 100_000_000;

/** A sort the storefront knows, else null (the newest first). */
export function parseListingSort(value: unknown): ListingSort | null {
  if (typeof value !== 'string') return null;
  return LISTING_SORTS.some((entry) => entry.value === value) ? (value as ListingSort) : null;
}

/** The view column and direction a sort orders by; null for the default (newest first). */
export function listingSortColumn(sort: ListingSort | null): { column: string; ascending: boolean } | null {
  switch (sort) {
    case 'price_asc':
      return { column: 'listing_price', ascending: true };
    case 'price_desc':
      return { column: 'listing_price', ascending: false };
    case 'name':
      return { column: 'name_lower', ascending: true };
    default:
      return null;
  }
}

/** A price bound in rupees (to the paisa), else null: empty, negative, over the maximum or not a number. */
export function parsePriceBound(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim().replace(/,/g, '');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(text)) return null;
  const amount = Number(text);
  return Number.isFinite(amount) && amount <= PRICE_FILTER_MAX ? amount : null;
}

export interface PriceRange {
  min: number | null;
  max: number | null;
}

/** Both bounds, swapped when given the wrong way round (₨500 to ₨100 means ₨100 to ₨500). */
export function parsePriceRange(min: unknown, max: unknown): PriceRange {
  const low = parsePriceBound(min);
  const high = parsePriceBound(max);
  if (low !== null && high !== null && low > high) return { min: high, max: low };
  return { min: low, max: high };
}

/** A server page's search params (`?sort=&min=&max=`), checked; `filtered` when any is set. */
export function filtersFromSearchParams(params: Record<string, string | string[] | undefined>): { sort: ListingSort; price: PriceRange; filtered: boolean } {
  const one = (value: string | string[] | undefined) => (typeof value === 'string' ? value : null);
  const { sort, price } = listingFiltersFrom({ get: (name) => one(params[name]) });
  return { sort, price, filtered: sort !== DEFAULT_SORT || price.min !== null || price.max !== null };
}

/** The filters a listing page's address carries (`?sort=&min=&max=`), checked. */
export function listingFiltersFrom(params: { get(name: string): string | null }): { sort: ListingSort; price: PriceRange } {
  return { sort: parseListingSort(params.get('sort')) ?? DEFAULT_SORT, price: parsePriceRange(params.get('min'), params.get('max')) };
}
