// Vendored from bdh lib/__tests__/listing-filters.test.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { filtersFromSearchParams, listingSortColumn, parseListingSort, parsePriceBound, parsePriceRange } from '@/lib/listing-filters';

describe('listing sort', () => {
  it('knows the storefront sorts only', () => {
    expect(parseListingSort('price_asc')).toBe('price_asc');
    expect(parseListingSort('price_desc')).toBe('price_desc');
    expect(parseListingSort('name')).toBe('name');
    expect(parseListingSort('newest')).toBe('newest');
    expect(parseListingSort('stock')).toBeNull();
    expect(parseListingSort('name; drop table products')).toBeNull();
    expect(parseListingSort(undefined)).toBeNull();
    expect(parseListingSort(['price_asc'])).toBeNull();
  });

  it('orders by the listing price or the name; the newest first by default', () => {
    expect(listingSortColumn('price_asc')).toEqual({ column: 'listing_price', ascending: true });
    expect(listingSortColumn('price_desc')).toEqual({ column: 'listing_price', ascending: false });
    expect(listingSortColumn('name')).toEqual({ column: 'name_lower', ascending: true });
    expect(listingSortColumn('newest')).toBeNull();
    expect(listingSortColumn(null)).toBeNull();
  });
});

describe('price range', () => {
  it('takes rupees to the paisa', () => {
    expect(parsePriceBound('50')).toBe(50);
    expect(parsePriceBound(' 120.50 ')).toBe(120.5);
    expect(parsePriceBound('1,250')).toBe(1250);
    expect(parsePriceBound(75)).toBe(75);
  });

  it('refuses anything else', () => {
    for (const value of ['', '-5', 'abc', '1.234', '1e3', '0x10', 'NaN', '999999999999', null, undefined, {}]) {
      expect(parsePriceBound(value)).toBeNull();
    }
  });

  it('swaps bounds given the wrong way round and keeps one-sided ranges', () => {
    expect(parsePriceRange('500', '100')).toEqual({ min: 100, max: 500 });
    expect(parsePriceRange('100', '')).toEqual({ min: 100, max: null });
    expect(parsePriceRange('', '80')).toEqual({ min: null, max: 80 });
    expect(parsePriceRange('x', 'y')).toEqual({ min: null, max: null });
  });
});

describe('filtersFromSearchParams', () => {
  it('reads ?sort=&min=&max= and says when the list is narrowed', () => {
    expect(filtersFromSearchParams({})).toEqual({ sort: 'newest', price: { min: null, max: null }, filtered: false });
    expect(filtersFromSearchParams({ sort: 'price_desc', min: '20', max: '10' })).toEqual({
      sort: 'price_desc',
      price: { min: 10, max: 20 },
      filtered: true,
    });
    expect(filtersFromSearchParams({ sort: 'bogus', min: ['1', '2'] })).toEqual({ sort: 'newest', price: { min: null, max: null }, filtered: false });
  });
});
