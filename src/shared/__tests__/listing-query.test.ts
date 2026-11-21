// Vendored from bdh lib/__tests__/listing-query.test.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import {
  brandPageHref,
  chosenBrand,
  CLEAR_FILTERS_HREF,
  parseBrandSlug,
  parseSearchScope,
  parseSearchTerm,
  productListHref,
  SEARCH_MAX,
  scopedSearchHref,
  searchScopeQuery,
  searchScopeValue,
} from '@/lib/listing-query';

describe('the search in the address', () => {
  it('is the text, trimmed', () => {
    expect(parseSearchTerm('  blue pen ')).toBe('blue pen');
    expect(parseSearchTerm('قلم')).toBe('قلم');
  });

  it('is empty for no search, or for anything that is not text', () => {
    expect(parseSearchTerm(null)).toBe('');
    expect(parseSearchTerm(undefined)).toBe('');
    expect(parseSearchTerm('   ')).toBe('');
    expect(parseSearchTerm(42)).toBe('');
    expect(parseSearchTerm({ search: 'pen' })).toBe('');
    expect(parseSearchTerm([42])).toBe('');
  });

  it('takes the first of repeated values', () => {
    expect(parseSearchTerm(['pen', 'pencil'])).toBe('pen');
  });

  it('drops control characters', () => {
    expect(parseSearchTerm('pen\u0000cil')).toBe('pencil');
    expect(parseSearchTerm('pen\ncil\t')).toBe('pencil');
    expect(parseSearchTerm('\u009bpen')).toBe('pen');
  });

  it('is cut at SEARCH_MAX whole characters', () => {
    expect(parseSearchTerm('a'.repeat(500))).toHaveLength(SEARCH_MAX);
    const emoji = parseSearchTerm('😀'.repeat(150));
    // Never half a character: the cut text is still valid UTF-16 (a lone surrogate can't be encoded).
    expect(() => encodeURIComponent(emoji)).not.toThrow();
    expect(Array.from(emoji)).toHaveLength(SEARCH_MAX);
  });

  it('keeps quotes and markup as plain text (it is only ever a query parameter and shown as text)', () => {
    expect(parseSearchTerm("' OR 1=1 --")).toBe("' OR 1=1 --");
    expect(parseSearchTerm('<script>alert(1)</script>')).toBe('<script>alert(1)</script>');
    expect(parseSearchTerm('pen"; drop table products; --')).toBe('pen"; drop table products; --');
  });
});

describe('the brand in the address', () => {
  it('is a slug, lower case', () => {
    expect(parseBrandSlug('dollar')).toBe('dollar');
    expect(parseBrandSlug(' Dollar ')).toBe('dollar');
    expect(parseBrandSlug('m-and-g')).toBe('m-and-g');
    expect(parseBrandSlug('برانڈ')).toBe('برانڈ');
    expect(parseBrandSlug(['dollar', 'piano'])).toBe('dollar');
  });

  it('ignores anything a slug cannot be', () => {
    expect(parseBrandSlug('../etc/passwd')).toBe('');
    expect(parseBrandSlug('<script>')).toBe('');
    expect(parseBrandSlug('dollar piano')).toBe('');
    expect(parseBrandSlug("dollar' or '1'='1")).toBe('');
    expect(parseBrandSlug('a'.repeat(101))).toBe('');
    expect(parseBrandSlug('')).toBe('');
    expect(parseBrandSlug(null)).toBe('');
    expect(parseBrandSlug(7)).toBe('');
  });

  const brands = [
    { slug: 'dollar', name: 'Dollar', productCount: 2 },
    { slug: 'piano', name: 'Piano', productCount: 0 },
  ];

  it('is chosen only when it is a brand with products on sale', () => {
    expect(chosenBrand(brands, 'dollar')).toEqual(brands[0]);
    expect(chosenBrand(brands, 'DOLLAR')).toEqual(brands[0]);
    expect(chosenBrand(brands, 'piano')).toBeNull();
    expect(chosenBrand(brands, 'nope')).toBeNull();
    expect(chosenBrand(brands, '<script>')).toBeNull();
    expect(chosenBrand(brands, undefined)).toBeNull();
    expect(chosenBrand(null, 'dollar')).toBeNull();
  });
});

describe('links to a product list', () => {
  it('no filter: every product', () => {
    expect(productListHref()).toBe('/products');
    expect(productListHref({ category: null, brand: '', search: '' })).toBe('/products');
    expect(CLEAR_FILTERS_HREF).toBe('/products');
  });

  it('a category: its page', () => {
    expect(productListHref({ category: 'Stationery' })).toBe('/categories/stationery');
    expect(productListHref({ category: 'Pens & Markers' })).toBe('/categories/pens-markers');
  });

  it('a brand: the list narrowed to it', () => {
    expect(productListHref({ brand: 'dollar' })).toBe('/products?brand=dollar');
  });

  it('a category and a brand', () => {
    expect(productListHref({ category: 'Stationery', brand: 'dollar' })).toBe('/categories/stationery?brand=dollar');
  });

  it('a search with filters, encoded', () => {
    expect(productListHref({ search: 'blue pen' })).toBe('/products?search=blue%20pen');
    expect(productListHref({ category: 'Stationery', brand: 'dollar', search: 'a&b=c#d' })).toBe('/categories/stationery?brand=dollar&search=a%26b%3Dc%23d');
    expect(productListHref({ search: 'قلم' })).toBe(`/products?search=${encodeURIComponent('قلم')}`);
  });

  it('a brand page, with its category and a search', () => {
    expect(brandPageHref('dollar')).toBe('/brands/dollar');
    expect(brandPageHref('dollar', { category: 'School Supplies', search: 'pen' })).toBe('/brands/dollar?category=School%20Supplies&search=pen');
  });

  it('reads back as it was built: a reload keeps the filters', () => {
    const scope = { category: 'Stationery', brand: 'dollar', search: "blue & 'gel' pen" };
    const url = new URL(productListHref(scope), 'https://shop.example');
    expect(url.pathname).toBe('/categories/stationery');
    expect(parseBrandSlug(url.searchParams.get('brand'))).toBe(scope.brand);
    expect(parseSearchTerm(url.searchParams.get('search'))).toBe(scope.search);

    const brandUrl = new URL(brandPageHref('dollar', { category: 'Art & Craft', search: 'pen' }), 'https://shop.example');
    expect(brandUrl.searchParams.get('category')).toBe('Art & Craft');
    expect(parseSearchTerm(brandUrl.searchParams.get('search'))).toBe('pen');
  });
});

describe("the header search's scope", () => {
  it('reads its "Search in" values', () => {
    expect(parseSearchScope('')).toBeNull();
    expect(parseSearchScope('category:Stationery')).toEqual({ kind: 'category', name: 'Stationery' });
    expect(parseSearchScope('category:Art: Paint')).toEqual({ kind: 'category', name: 'Art: Paint' });
    expect(parseSearchScope('brand:dollar')).toEqual({ kind: 'brand', slug: 'dollar' });
    expect(parseSearchScope('brand:<script>')).toBeNull();
    expect(parseSearchScope('category:')).toBeNull();
    expect(parseSearchScope('size:A4')).toBeNull();
  });

  it('writes them back', () => {
    for (const value of ['', 'category:Stationery', 'brand:dollar']) expect(searchScopeValue(parseSearchScope(value))).toBe(value);
  });

  it('searches everything, one category or one brand', () => {
    expect(scopedSearchHref(null, 'pen')).toBe('/products?search=pen');
    expect(scopedSearchHref({ kind: 'category', name: 'Stationery' }, 'blue pen')).toBe('/categories/stationery?search=blue%20pen');
    expect(scopedSearchHref({ kind: 'brand', slug: 'dollar' }, 'pen')).toBe('/brands/dollar?search=pen');
  });

  it('narrows the suggestions the same way', () => {
    expect(searchScopeQuery(null)).toBe('');
    expect(searchScopeQuery({ kind: 'category', name: 'Art & Craft' })).toBe('&category=Art%20%26%20Craft');
    expect(searchScopeQuery({ kind: 'brand', slug: 'dollar' })).toBe('&brand=dollar');
  });
});
