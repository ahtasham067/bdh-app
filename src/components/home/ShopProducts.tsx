// "Shop our products" (app/page-client.tsx; design homeBody()): newest first, 20 at a time, with the
// count, cards or list, a name search, the category chips and "Show more products". Products already
// on the phone stay shown when a refresh fails; with none, offline says the list isn't saved, and a
// failure says what failed (no server answer, a server error, an answer the app can't read), with Retry.
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Category } from '@/api/catalog';
import { userMessage } from '@/api/errors';
import { SEARCH_DELAY_MS, useDebounced, useProductList } from '@/api/queries';
import { ProductGrid } from '@/components/product/ProductGrid';
import { ViewToggle } from '@/components/product/ViewToggle';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { SectionHead } from '@/components/ui/SectionHead';
import { SearchField } from '@/components/ui/SearchField';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { LoadError, NOT_SAVED } from '@/components/ui/States';
import { parseSearchTerm } from '@/lib/listing-query';
import { useOnline } from '@/offline/network';
import { useProductView } from '@/storage/prefs';
import { type } from '@/theme/type';
import { colors, space } from '@/theme/tokens';

const LOAD_PRODUCTS = { action: 'load the products' };

/**
 * `quiet`: Home's own notice already says nothing could be loaded, so the grid adds no error for Home's
 * own list. A category or a search picked here is a list of its own, with its own error and Try again.
 */
export function ShopProducts({ categories, quiet = false }: { categories: Category[]; quiet?: boolean }) {
  const [view, setView] = useProductView();
  const [category, setCategory] = useState('All');
  const [input, setInput] = useState('');
  const search = useDebounced(parseSearchTerm(input), SEARCH_DELAY_MS);
  const online = useOnline();
  const list = useProductList({ category: category === 'All' ? undefined : category, search: search || undefined });
  const products = list.data?.pages.flatMap((page) => page.products) ?? [];
  const total = list.data?.pages[0]?.pagination.totalCount ?? products.length;

  return (
    <View style={styles.section} testID="shop-products">
      <SectionHead title="Shop our products" />
      <View style={styles.tools}>
        <Text style={[type.small, styles.muted, styles.cell]}>
          {list.data && !list.isPlaceholderData && products.length > 0 ? `Showing ${products.length} of ${total} product${total !== 1 ? 's' : ''}` : ''}
        </Text>
        <ViewToggle view={view} onChange={setView} />
      </View>
      <SearchField value={input} onChangeText={setInput} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll} contentContainerStyle={styles.chips}>
        {['All', ...categories.map((entry) => entry.name)].map((name) => (
          <Chip key={name} label={name} selected={category === name} onPress={() => setCategory(name)} />
        ))}
      </ScrollView>
      {!list.data && !online ? (
        <Text style={[type.body, styles.empty]}>{NOT_SAVED}</Text>
      ) : list.isPending ? (
        <View style={styles.skeletons} testID="products-loading" accessibilityLabel="Loading products">
          <SkeletonCard style={styles.cell} />
          <SkeletonCard style={styles.cell} />
        </View>
      ) : list.isError && products.length === 0 ? (
        quiet && category === 'All' && !search ? null : (
          <LoadError message={userMessage(list.error, LOAD_PRODUCTS)} onRetry={() => list.refetch()} />
        )
      ) : products.length === 0 ? (
        <Text style={[type.body, styles.empty]}>{search ? 'No products found matching your search' : 'No products found in this category'}</Text>
      ) : (
        <ProductGrid products={products} view={view} />
      )}
      {list.hasNextPage ? (
        online ? (
          <Button
            label={list.isFetchingNextPage ? 'Loading...' : 'Show more products'}
            tone="outline"
            block
            disabled={list.isFetchingNextPage}
            onPress={() => list.fetchNextPage()}
            icon={list.isFetchingNextPage ? <ActivityIndicator color={colors.navy} /> : undefined}
          />
        ) : (
          <Text style={[type.small, styles.muted, styles.center]}>More products need a connection</Text>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  tools: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  muted: { color: colors.inkMuted },
  chipsScroll: { marginHorizontal: -16 },
  chips: { gap: 8, paddingHorizontal: 16 },
  skeletons: { flexDirection: 'row', gap: 10 },
  cell: { flex: 1 },
  empty: { textAlign: 'center', paddingVertical: 24, color: colors.inkMuted },
  center: { textAlign: 'center' },
});
