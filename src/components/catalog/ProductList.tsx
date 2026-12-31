// The product list (SCREENS_AND_FLOWS "Category, Brand and Search results (one list screen)"; designs
// 04, 05, 08, 08b, 09, 43, 43b, 43c, 45, 48; the website's products-client.tsx). One screen for
// /products, /categories/<slug> and /brands/<slug>:
// - the search runs once typing rests for 300 ms and stays in the route's params, as do the brand,
//   the category (where it is filtered in place), the sort and the price range;
// - Filters (category chips, brand chips, Sort, Price) sit behind a button with their count; the
//   filters on show as removable chips, with Clear filters back to all products; filters combine (AND);
// - cards or rows (remembered), 20 at a time, the next page near the end with a footer spinner;
// - empty, error and offline states with the website's words.
import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import CloudOff from 'lucide-react-native/icons/cloud-off';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { categoryKey, type BrandDetail, type Category, type CatalogProduct } from '@/api/catalog';
import { userMessage } from '@/api/errors';
import { SEARCH_DELAY_MS, useBrandSearch, useBrands, useCategories, useDebounced, useProductList } from '@/api/queries';
import { CountBadge, ScreenHeader } from '@/components/AppHeader';
import { FiltersSheet, type ChipOption } from '@/components/catalog/FiltersSheet';
import { ChevronDownIcon, FilterIcon, SearchIcon, TagIcon } from '@/components/ink/icons';
import { ProductCard } from '@/components/product/ProductCard';
import { ViewToggle } from '@/components/product/ViewToggle';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { ActiveFilterChip, Chip } from '@/components/ui/Chip';
import { useDelayedFlag } from '@/components/ui/delayed';
import { Notice } from '@/components/ui/Notice';
import { SearchField } from '@/components/ui/SearchField';
import type { SheetHandle } from '@/components/ui/Sheet';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { targetSlop } from '@/components/ui/target';
import { EmptyState, LoadError, NOT_SAVED } from '@/components/ui/States';
import { BRAND } from '@/lib/brand';
import { brandCategoryPath, brandPath } from '@/lib/brands';
import { DEFAULT_SORT, LISTING_SORTS, parseListingSort, parsePriceRange, type ListingSort, type PriceRange } from '@/lib/listing-filters';
import { chosenBrand, CLEAR_FILTERS_HREF, parseBrandSlug, parseSearchTerm, productListHref } from '@/lib/listing-query';
import { useOnline } from '@/offline/network';
import { useProductView } from '@/storage/prefs';
import { font } from '@/theme/fonts';
import { useTextScale } from '@/theme/textScale';
import { type } from '@/theme/type';
import { colors, radius, space } from '@/theme/tokens';

export type ListPage = { kind: 'all' } | { kind: 'category'; category: Category } | { kind: 'brand'; brand: BrandDetail };

type Params = { search?: string; brand?: string; category?: string; sort?: string; min?: string; max?: string };

const LOAD_PRODUCTS = { action: 'load the products' };
const NEXT_PAGE_SPINNER_MS = 300;

/** The empty list's words (products-client.tsx emptyMessage). */
export function emptyMessage({
  priced,
  search,
  brand,
  category,
  categoryPage,
}: {
  priced: boolean;
  search: string;
  brand: string | null;
  category: string | null;
  categoryPage: boolean;
}): string {
  if (priced) return 'No products found in this price range';
  if (search) return 'No products found matching your search';
  if (brand && category) return `No ${brand} products in ${category}`;
  if (categoryPage) return 'No products found matching your search';
  return 'No products found';
}

/** `?category=` on all products: trimmed; none for "All", an empty value or a value given twice. */
function categoryParam(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name && name !== 'All' && name !== 'all' ? name : null;
}

type Checked = { value: string | null; dropped: boolean; waiting: boolean };

/**
 * A filter from the link, checked against its list (the categories, all brands), as the website does on the
 * server: known, it applies at once; unknown once the list has answered, it is dropped; until then the
 * products wait; with no list and none coming (offline, a failure), it applies as given.
 */
export function checkFilter(value: string | null, known: boolean | undefined, pending: boolean): Checked {
  if (!value || known) return { value, dropped: false, waiting: false };
  if (pending) return { value, dropped: false, waiting: true };
  if (known === undefined) return { value, dropped: false, waiting: false };
  return { value: null, dropped: true, waiting: false };
}

type CheckList = { refetch: () => Promise<unknown>; isFetching: boolean; isFetchedAfterMount: boolean; failureCount: number };

/**
 * Checks a filter against `list`. A value the list (even a saved, stale one) holds applies at once. One it
 * doesn't is asked about once more (it may be new) and decided on that answer, which then stays: a later
 * refresh in the background doesn't undo it. Offline, or once an ask has failed, it is decided on what there is.
 */
function useCheckedFilter(value: string | null, known: boolean | undefined, list: CheckList, online: boolean): Checked {
  const unknown = Boolean(value) && known !== true;
  const pending = unknown && online && !list.isFetchedAfterMount && list.failureCount === 0;
  const { refetch, isFetching } = list;
  useEffect(() => {
    if (pending && !isFetching) void refetch();
  }, [pending, isFetching, refetch]);
  return checkFilter(value, known, pending);
}

function setParams(next: Partial<Params>) {
  // An empty value removes the parameter.
  const cleaned = Object.fromEntries(Object.entries(next).map(([key, value]) => [key, value ? value : undefined]));
  router.setParams(cleaned);
}

export function ProductList({ page }: { page: ListPage }) {
  const params = useLocalSearchParams<Params>();
  const online = useOnline();
  const [view, setView] = useProductView();
  const textScale = useTextScale();
  const sheet = useRef<SheetHandle>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  // The search: what the field holds, and (once typing rests) what the list runs, kept in the params.
  const urlSearch = parseSearchTerm(params.search);
  const [input, setInput] = useState(urlSearch);
  const [seenUrlSearch, setSeenUrlSearch] = useState(urlSearch);
  if (urlSearch !== seenUrlSearch) {
    setSeenUrlSearch(urlSearch);
    setInput(urlSearch);
  }
  const typed = useDebounced(parseSearchTerm(input), SEARCH_DELAY_MS);
  useEffect(() => {
    if (typed !== urlSearch) setParams({ search: typed });
    // Only the settled text moves the params.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typed]);
  const search = urlSearch;

  const sort: ListingSort = parseListingSort(params.sort) ?? DEFAULT_SORT;
  const price: PriceRange = parsePriceRange(params.min, params.max);
  const priced = price.min !== null || price.max !== null;
  const brandCategories = page.kind === 'brand' ? page.brand.categories : [];
  const categories = useCategories();
  // All brands with products on sale: the brand in the link is checked against them, and named from them.
  const allBrands = useBrands();

  // One checked category and one checked brand, used for everything below. A category's page and a brand's page
  // are their own category and brand; a brand's page checks its category against the brand's categories.
  const rawCategory = page.kind === 'all' ? categoryParam(params.category) : null;
  const categoryCheck = useCheckedFilter(
    rawCategory,
    categories.data ? categories.data.some((entry) => entry.name === rawCategory) : undefined,
    categories,
    online,
  );
  const category =
    page.kind === 'category'
      ? page.category.name
      : page.kind === 'brand'
        ? brandCategories.some((entry) => entry.name === params.category)
          ? params.category!
          : null
        : categoryCheck.value;
  const missingCategory = categoryCheck.dropped ? rawCategory : null;
  // The brand chips: the brands with products on sale in this list (all products, or this category).
  const brands = useBrands(page.kind === 'brand' || categoryCheck.waiting ? undefined : (category ?? undefined));
  // A brand is known when all brands or this category's brands have it (either may be the fresher).
  const rawBrand = page.kind === 'brand' ? '' : parseBrandSlug(params.brand);
  const brandLists = [allBrands.data, brands.data].filter((entry) => entry !== undefined);
  const brandCheck = useCheckedFilter(
    rawBrand || null,
    brandLists.length > 0 ? brandLists.some((entry) => chosenBrand(entry, rawBrand) !== null) : undefined,
    allBrands,
    online,
  );
  const brandFilter = brandCheck.value ?? '';
  const checking = categoryCheck.waiting || brandCheck.waiting;
  const brandOptions = page.kind === 'brand' ? [] : (brands.data ?? []);
  const brandName =
    allBrands.data?.find((entry) => entry.slug === brandFilter)?.name ?? brandOptions.find((entry) => entry.slug === brandFilter)?.name ?? brandFilter;
  const brandSlug = page.kind === 'brand' ? page.brand.slug : brandFilter;

  const list = useProductList(
    {
      category: category ?? undefined,
      brand: brandSlug || undefined,
      search: search || undefined,
      sort: sort === 'newest' ? undefined : sort,
      minPrice: price.min ?? undefined,
      maxPrice: price.max ?? undefined,
    },
    { enabled: !checking },
  );
  const products: CatalogProduct[] = list.data?.pages.flatMap((entry) => entry.products) ?? [];
  // The next page's spinner only if it takes over 300 ms (NON_FUNCTIONAL "Lists").
  const slowNextPage = useDelayedFlag(list.isFetchingNextPage, NEXT_PAGE_SPINNER_MS);

  // A search that names a brand: its page and its categories.
  const namedBrands = useBrandSearch(search, page.kind !== 'brand' && search.length >= 2).data ?? [];

  // Picking a category keeps the brand and the search (filters combine). On a category page it opens that
  // category's page, keeping the rest.
  const goCategory = (name: string | null) => {
    if (page.kind === 'all') setParams({ category: name ?? '' });
    else if (page.kind === 'brand') setParams({ category: name ?? '' });
    else router.replace(productListHref({ category: name, brand: brandFilter, search }) as never);
  };
  // Picking a brand drops a category that no longer exists (the website's brand links don't carry it).
  const pickBrand = (slug: string) => setParams(missingCategory ? { brand: slug, category: '' } : { brand: slug });
  const clearAll = () => {
    setInput('');
    if (page.kind === 'all') setParams({ search: '', brand: '', category: '', sort: '', min: '', max: '' });
    else router.replace(CLEAR_FILTERS_HREF);
  };

  // The filters on show, each removable.
  const active: { key: string; name: string; value: string; remove: () => void }[] = [];
  if (category) active.push({ key: 'category', name: 'Category', value: category, remove: () => goCategory(null) });
  if (page.kind === 'brand') {
    active.push({
      key: 'brand',
      name: 'Brand',
      value: page.brand.name,
      remove: () => router.replace(productListHref({ category, search }) as never),
    });
  } else if (brandFilter) {
    active.push({ key: 'brand', name: 'Brand', value: brandName, remove: () => setParams({ brand: '' }) });
  }
  if (search) {
    active.push({
      key: 'search',
      name: 'Search',
      value: search,
      remove: () => {
        setInput('');
        setParams({ search: '' });
      },
    });
  }
  // As on the website: the category (the page's, or one picked on a brand's page), the brand, the price.
  const filterCount = (category ? 1 : 0) + (brandFilter ? 1 : 0) + (priced ? 1 : 0);

  const categoryChips: ChipOption[] | undefined =
    page.kind === 'brand'
      ? undefined
      : [
          { key: 'all', label: 'All products', selected: category === null, onPress: () => goCategory(null) },
          ...(categories.data ?? []).map((entry) => ({
            key: categoryKey(entry),
            label: entry.name,
            selected: category === entry.name,
            onPress: () => goCategory(entry.name),
          })),
        ];
  const brandChips: ChipOption[] | undefined =
    page.kind === 'brand' || brandOptions.length === 0
      ? undefined
      : [
          { key: 'all', label: category ? `All in ${category}` : 'All brands', selected: !brandFilter, onPress: () => pickBrand('') },
          ...brandOptions.map((entry) => ({
            key: String(entry.id),
            label: entry.name,
            count: entry.productCount,
            selected: brandFilter === entry.slug,
            onPress: () => pickBrand(entry.slug),
          })),
        ];

  // The headers keep the screen names (the designs, the website's breadcrumbs); the leads are the website's.
  const title = page.kind === 'brand' ? page.brand.name : page.kind === 'category' ? page.category.name : 'Products';
  // The brand's own total (the sum of its categories, the website's brandTotal), whatever is picked below.
  const brandTotal = brandCategories.reduce((sum, entry) => sum + entry.productCount, 0);
  const sub = page.kind === 'brand' && brandTotal > 0 ? `${brandTotal} ${brandTotal === 1 ? 'product' : 'products'}` : undefined;
  const lead =
    page.kind === 'category'
      ? page.category.description?.trim() || `Browse ${page.category.name.toLowerCase()} at ${BRAND.name}, Sahiwal.`
      : page.kind === 'brand'
        ? page.brand.description?.trim() || `${page.brand.name} products at ${BRAND.name}, Sahiwal, by category.`
        : 'Browse our full range of quality stationery and general store items. Find everything you need for your home, office and school.';
  const sortLabel = LISTING_SORTS.find((entry) => entry.value === sort)?.label ?? LISTING_SORTS[0].label;
  const openFilters = () => {
    setFiltersOpen(true);
    sheet.current?.open();
  };

  const header = (
    <View style={styles.tools}>
      {lead ? <Text style={[type.body, styles.soft]}>{lead}</Text> : null}
      {page.kind === 'brand' ? (
        <>
          <Text style={styles.heading} accessibilityRole="header">
            {brandCategories.length > 0 ? `${page.brand.name} by category` : `No ${page.brand.name} products on sale right now`}
          </Text>
          {brandCategories.length > 0 ? (
            <View style={styles.chipRow}>
              {[
                { name: null as string | null, label: 'All categories', count: brandTotal },
                ...brandCategories.map((entry) => ({ name: entry.name as string | null, label: entry.name, count: entry.productCount })),
              ].map((entry) => (
                <Chip key={entry.label} label={entry.label} count={entry.count} selected={category === entry.name} onPress={() => goCategory(entry.name)} />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
      <View style={styles.toolRow}>
        <Pressable
          onPress={openFilters}
          accessibilityRole="button"
          accessibilityLabel={filterCount > 0 ? `Filters, ${filterCount} chosen` : 'Filters'}
          accessibilityState={{ expanded: filtersOpen }}
          hitSlop={targetSlop(44)}
          style={styles.control}
          testID="filters-button"
        >
          <FilterIcon size={18} strokeWidth={2} color={colors.inkSoft} />
          <Text style={styles.controlText}>Filters</Text>
          {filterCount > 0 ? <CountBadge count={filterCount} /> : null}
        </Pressable>
        <Pressable onPress={openFilters} accessibilityRole="button" accessibilityLabel={`Sort: ${sortLabel}`} hitSlop={targetSlop(44)} style={styles.control}>
          <Text style={styles.controlText}>Sort: {sortLabel}</Text>
          <ChevronDownIcon size={16} color={colors.inkSoft} />
        </Pressable>
      </View>
      {missingCategory ? <Notice tone="info">{`The category “${missingCategory}” is no longer available. Showing all products.`}</Notice> : null}
      {/* The products shown so far, once this list's own answer is in (the website shows it when not loading). */}
      <View style={styles.countRow}>
        <View style={styles.grow}>
          {products.length > 0 && !list.isPlaceholderData ? (
            <Text style={[type.small, styles.muted]}>{`Showing ${products.length} ${products.length === 1 ? 'product' : 'products'}`}</Text>
          ) : null}
        </View>
        <ViewToggle view={view} onChange={setView} />
      </View>
      {active.length > 0 ? (
        <View style={styles.chipRow} accessibilityLabel="Active filters">
          {active.map((filter) => (
            <ActiveFilterChip key={filter.key} name={filter.name} value={filter.value} onRemove={filter.remove} />
          ))}
          <Button label="Clear filters" tone="outline" size="sm" onPress={clearAll} />
        </View>
      ) : null}
      {namedBrands.length > 0 ? (
        <Notice tone="info" title={namedBrands.length === 1 ? 'A brand matches your search' : 'Brands match your search'}>
          {namedBrands.map((entry) => (
            <View key={entry.id} style={styles.named}>
              <Text style={styles.namedText}>
                <Text style={styles.link} accessibilityRole="link" onPress={() => router.push(brandPath(entry.slug) as `/brands/${string}`)}>
                  {entry.name}
                </Text>
                : see all its categories
              </Text>
              <View style={styles.chipRow}>
                {entry.categories.map((categoryEntry) => (
                  <Chip
                    key={categoryEntry.name}
                    label={categoryEntry.name}
                    count={categoryEntry.productCount}
                    role="link"
                    onPress={() => router.push(brandCategoryPath(entry.slug, categoryEntry.name) as never)}
                  />
                ))}
              </View>
            </View>
          ))}
        </Notice>
      ) : null}
    </View>
  );

  let body: React.ReactElement | null = null;
  if (list.isPending && online) {
    body = (
      <View style={styles.skeletons} testID="list-loading">
        <SkeletonCard style={styles.cell} />
        <SkeletonCard style={styles.cell} />
      </View>
    );
  } else if (!list.data && !online) {
    body = (
      <EmptyState icon={<CloudOff size={34} color={colors.navy} strokeWidth={2} />} title={NOT_SAVED} testID="list-not-saved">
        {active.length > 0 || priced ? <Button label="Clear filters" tone="outline" size="lg" onPress={clearAll} /> : null}
        <Button label="Try again" tone="navy" size="lg" onPress={() => list.refetch()} icon={<RefreshCw size={18} color={colors.surface} strokeWidth={2} />} />
      </EmptyState>
    );
  } else if (list.isError && products.length === 0) {
    body = <LoadError message={userMessage(list.error, LOAD_PRODUCTS)} onRetry={() => list.refetch()} />;
  } else if (products.length === 0) {
    body = (
      <EmptyState
        icon={priced ? <TagIcon size={34} /> : <SearchIcon size={34} />}
        title={emptyMessage({
          priced,
          search,
          brand: active.find((entry) => entry.key === 'brand')?.value ?? null,
          category,
          categoryPage: page.kind === 'category',
        })}
        testID="list-empty"
      >
        {active.length > 0 || priced ? <Button label="Clear filters" tone="outline" size="lg" onPress={clearAll} /> : null}
      </EmptyState>
    );
  }

  // A next page that failed waits for Try again (the website's "Show more products" asks again), so a
  // failing server isn't asked over and over by the list's end.
  const footer = list.isFetchingNextPage ? (
    slowNextPage ? (
      <ActivityIndicator color={colors.navy} style={styles.footer} accessibilityLabel="Loading more products" testID="list-next-page" />
    ) : null
  ) : list.isFetchNextPageError ? (
    <LoadError message={userMessage(list.error, { action: 'load more products' })} onRetry={() => void list.fetchNextPage()} style={styles.footer} />
  ) : list.hasNextPage && !online ? (
    <Text style={[type.small, styles.muted, styles.footer, styles.center]}>More products need a connection</Text>
  ) : null;

  const columns = view === 'grid' ? textScale.columns : 1;
  return (
    <Screen
      header={
        <ScreenHeader
          title={title}
          sub={sub}
          back={page.kind !== 'all'}
          below={<SearchField value={input} onChangeText={setInput} onSubmit={() => setParams({ search: parseSearchTerm(input) })} />}
        />
      }
      testID="screen-products"
    >
      <FlashList
        key={columns}
        testID="product-list"
        data={body ? [] : products}
        numColumns={columns}
        keyExtractor={(product, index) => `${product.id}-${index}`}
        renderItem={({ item, index }) => (
          <View style={columns === 2 ? styles.gridCell : styles.listCell}>
            <ProductCard product={item} index={index} layout={view === 'grid' ? 'grid' : 'list'} />
          </View>
        )}
        ListHeaderComponent={
          <View>
            {header}
            {body}
          </View>
        }
        ListFooterComponent={footer}
        contentContainerStyle={styles.content}
        onEndReachedThreshold={0.5}
        onEndReached={() => {
          if (list.hasNextPage && !list.isFetchingNextPage && !list.isFetchNextPageError && online && !checking) void list.fetchNextPage();
        }}
        refreshing={list.isRefetching && !list.isFetchingNextPage}
        // While the link's filters are being checked, a pull asks the lists they are checked against (a refetch
        // would ignore the hold and ask for the products with an unchecked filter).
        onRefresh={() => {
          if (checking) {
            void categories.refetch();
            void allBrands.refetch();
          } else void list.refetch();
        }}
        keyboardShouldPersistTaps="handled"
      />
      <FiltersSheet
        ref={sheet}
        categories={categoryChips}
        brands={brandChips}
        sort={sort}
        onSortChange={(next) => setParams({ sort: next === DEFAULT_SORT ? '' : next })}
        price={price}
        onPriceChange={(next) => setParams({ min: next.min === null ? '' : String(next.min), max: next.max === null ? '' : String(next.max) })}
        onClose={() => setFiltersOpen(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 11, paddingTop: 12, paddingBottom: 24 },
  tools: { gap: 12, paddingHorizontal: 5, paddingBottom: 12 },
  soft: { color: colors.inkSoft },
  heading: { ...font(800), fontSize: 16, color: colors.navy },
  muted: { color: colors.inkMuted },
  // Filters and Sort share the whole width, side by side while both fit, else one under the other.
  toolRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grow: { flex: 1 },
  control: {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: space.sm,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.inkMuted,
  },
  controlText: { ...font(700), fontSize: 14, color: colors.inkSoft, textAlign: 'center', flexShrink: 1 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  named: { gap: 6, marginTop: 4 },
  namedText: { ...font(600), fontSize: 14, lineHeight: 20, color: colors.navy },
  link: { ...font(800), color: colors.cobalt, textDecorationLine: 'underline' },
  skeletons: { flexDirection: 'row', gap: 10, paddingHorizontal: 5 },
  cell: { flex: 1 },
  gridCell: { flex: 1, paddingHorizontal: 5, paddingBottom: 10 },
  listCell: { paddingHorizontal: 5, paddingBottom: 12 },
  footer: { marginVertical: 16 },
  center: { textAlign: 'center' },
});
