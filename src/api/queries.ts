// The catalog's queries. Each key starts with its cache family (src/offline/cachePolicy.ts), which
// sets how fresh it stays and how long it is kept on the phone.
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import {
  FEATURED_COUNT,
  fetchBrand,
  fetchBrands,
  fetchCategories,
  fetchOrdering,
  fetchProduct,
  fetchProducts,
  fetchProductsByIds,
  fetchRelated,
  fetchSettings,
  fetchStoreHours,
  fetchSuggestions,
  type ProductQuery,
} from '@/api/catalog';
import { useOnline } from '@/offline/network';

/** A list's filters with empty ones left out, so equal lists share one key (and one saved copy). */
export function listQuery(query: ProductQuery): ProductQuery {
  const clean: ProductQuery = {};
  if (query.category) clean.category = query.category;
  if (query.brand) clean.brand = query.brand;
  if (query.search) clean.search = query.search;
  if (query.sort) clean.sort = query.sort;
  if (query.minPrice !== undefined) clean.minPrice = query.minPrice;
  if (query.maxPrice !== undefined) clean.maxPrice = query.maxPrice;
  return clean;
}

export const queryKeys = {
  categories: () => ['categories'] as const,
  brands: (category?: string) => ['brands', category ?? null] as const,
  brand: (slug: string) => ['brand', slug] as const,
  featured: () => ['featured'] as const,
  list: (query: ProductQuery) => ['list', listQuery(query)] as const,
  product: (slug: string) => ['product', slug] as const,
  related: (id: number) => ['related', id] as const,
  storeHours: () => ['store-hours'] as const,
  settings: () => ['settings'] as const,
  ordering: () => ['ordering'] as const,
  suggestions: (q: string, scope: { category?: string; brand?: string }) => ['suggestions', q, scope] as const,
  brandSearch: (term: string) => ['brand-search', term] as const,
  byIds: (ids: number[]) => ['by-ids', ids] as const,
};

export function useCategories() {
  return useQuery({ queryKey: queryKeys.categories(), queryFn: ({ signal }) => fetchCategories({ signal }) });
}

/** Active brands with products on sale; in one category when `category` is given. */
export function useBrands(category?: string) {
  return useQuery({
    queryKey: queryKeys.brands(category),
    queryFn: ({ signal }) => fetchBrands({ category, signal }),
    select: (brands) => brands.filter((brand) => brand.productCount > 0),
  });
}

export function useBrand(slug: string) {
  return useQuery({ queryKey: queryKeys.brand(slug), queryFn: ({ signal }) => fetchBrand(slug, { signal }), enabled: Boolean(slug) });
}

/** Home's featured products (the hero collage and the featured rail). */
export function useFeatured() {
  return useQuery({
    queryKey: queryKeys.featured(),
    queryFn: async ({ signal }) => (await fetchProducts({ featured: true, perPage: FEATURED_COUNT }, { signal })).products,
  });
}

/** A product list, page by page (20 a page); the next page is asked for near the end. */
/** A product list, 20 at a time. `enabled: false` holds it (the list's filters are still being checked). */
export function useProductList(query: ProductQuery, { enabled = true }: { enabled?: boolean } = {}) {
  return useInfiniteQuery({
    queryKey: queryKeys.list(query),
    queryFn: ({ pageParam, signal }) => fetchProducts({ ...listQuery(query), page: pageParam }, { signal }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.pagination.currentPage < last.pagination.totalPages ? last.pagination.currentPage + 1 : undefined),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** A product by its link (slug, or id). One found by its id is also kept under its slug, where the cards link it. */
export function useProduct(slug: string) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: queryKeys.product(slug),
    queryFn: async ({ signal }) => {
      const product = await fetchProduct(slug, { signal });
      if (product.slug && product.slug !== slug) queryClient.setQueryData(queryKeys.product(product.slug), product);
      return product;
    },
    enabled: Boolean(slug),
  });
}

/**
 * Related products are a bonus: a failure isn't retried, and the screen shows "No related products
 * found." as it does for none. The failure still reaches the query cache, so an unreachable shop is noted.
 */
export function useRelated(id: number | undefined) {
  return useQuery({
    queryKey: queryKeys.related(id ?? 0),
    queryFn: ({ signal }) => fetchRelated(id!, { signal }),
    enabled: id !== undefined,
    retry: false,
  });
}

export function useStoreHours() {
  return useQuery({ queryKey: queryKeys.storeHours(), queryFn: ({ signal }) => fetchStoreHours({ signal }) });
}

/** The store settings shown (free delivery threshold, urgent delivery, opening hours): display only. */
export function useSettings() {
  return useQuery({ queryKey: queryKeys.settings(), queryFn: ({ signal }) => fetchSettings({ signal }) });
}

/**
 * Today's ordering status (the day-off notice, the delivery times): always asked, never saved. The
 * checkout asks again every minute (`pollMs`), so a time that closes meanwhile disappears.
 */
export function useOrdering({ pollMs }: { pollMs?: number } = {}) {
  return useQuery({
    queryKey: queryKeys.ordering(),
    queryFn: ({ signal }) => fetchOrdering({ signal }),
    staleTime: 0,
    gcTime: 5 * 60 * 1000,
    ...(pollMs && { refetchInterval: pollMs }),
  });
}

/** Products by id (the wishlist's live prices); not saved: offline, the wishlist shows its own entries. */
export function useProductsByIds(ids: number[]) {
  return useQuery({
    queryKey: queryKeys.byIds(ids),
    queryFn: ({ signal }) => fetchProductsByIds(ids, { signal }),
    enabled: ids.length > 0,
    placeholderData: keepPreviousData,
  });
}

/** `value` once it has stopped changing for `delayMs`; clearing (an empty string) applies at once. */
export function useDebounced<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (Object.is(value, settled)) return;
    const timer = setTimeout(() => setSettled(value), value === '' ? 0 : delayMs);
    return () => clearTimeout(timer);
  }, [value, settled, delayMs]);
  return settled;
}

/** How long typing rests before a search runs (SCREENS_AND_FLOWS "Search field", NON_FUNCTIONAL). */
export const SEARCH_DELAY_MS = 300;

/**
 * Suggestions for what is being typed: asked 300 ms after typing rests, an older answer dropped (its
 * request aborted), at most 8, inside the "Search in" choice. Off while offline.
 */
export function useSuggestions(term: string, scope: { category?: string; brand?: string }) {
  const online = useOnline();
  const q = useDebounced(term.trim(), SEARCH_DELAY_MS);
  return useQuery({
    queryKey: queryKeys.suggestions(q, scope),
    queryFn: ({ signal }) => fetchSuggestions({ q, ...scope }, { signal }),
    enabled: online && q.length > 0,
    staleTime: 60 * 1000,
  });
}

/** Brands whose names hold a search (the list's "A brand matches your search"), from 2 letters. */
export function useBrandSearch(term: string, enabled: boolean) {
  const q = useDebounced(term.trim().toLowerCase(), 250);
  return useQuery({
    queryKey: queryKeys.brandSearch(q),
    queryFn: ({ signal }) => fetchBrands({ search: q, signal }),
    select: (brands) => brands.filter((brand) => brand.productCount > 0 && brand.active !== false),
    enabled: enabled && q.length >= 2,
    staleTime: 60 * 1000,
  });
}
