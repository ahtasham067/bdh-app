// The Search tab (SCREENS_AND_FLOWS "Search (tab)", designs 03 and 03b; the website's header search,
// components/search-autocomplete.tsx): typing shows up to 8 suggestions 300 ms after it rests — the
// brands that match, each with its product count and its categories as links, then the products with their covers — and
// "View all results for “pen”". "Search in" (All products, a category or a brand) keeps the
// suggestions and the results to that choice. Offline, the suggestions are off; the results come from
// the lists saved on the phone. No recent searches (the website has none).
import { router, useFocusEffect } from 'expo-router';
import Store from 'lucide-react-native/icons/store';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { categoryKey, type SuggestionProduct, type Suggestions } from '@/api/catalog';
import { useBrands, useCategories, useSuggestions } from '@/api/queries';
import { ScreenHeader } from '@/components/AppHeader';
import { ArrowRightIcon, ChevronDownIcon } from '@/components/ink/icons';
import { productHref } from '@/components/product/ProductCard';
import { ProductImage } from '@/components/product/ProductImage';
import { priceLabel } from '@/components/product/ProductPrice';
import { Screen } from '@/components/Screen';
import { Chip } from '@/components/ui/Chip';
import { SearchField, type SearchFieldRef } from '@/components/ui/SearchField';
import { Sheet, type SheetHandle } from '@/components/ui/Sheet';
import { Ring } from '@/components/ui/States';
import { lineStyles } from '@/components/ui/line';
import { targetSlop } from '@/components/ui/target';
import { brandCategoryPath, brandPath } from '@/lib/brands';
import type { ProductJson } from '@/lib/client/purchase';
import { parseSearchTerm, scopedSearchHref, type SearchScope } from '@/lib/listing-query';
import { useOnline } from '@/offline/network';
import { font } from '@/theme/fonts';
import { useTextScale } from '@/theme/textScale';
import { type } from '@/theme/type';
import { colors, radius, space } from '@/theme/tokens';

/** A suggestion's price, as the website's header search words it. */
export function suggestionPrice(suggestion: SuggestionProduct): string {
  return priceLabel(suggestion as unknown as ProductJson & { priceRange?: string | null });
}

function SectionLabel({ children }: { children: string }) {
  return (
    <View style={styles.sectionLabel}>
      <Text style={styles.label} accessibilityRole="header">
        {children}
      </Text>
    </View>
  );
}

function SuggestionList({ data, term, scope }: { data: Suggestions; term: string; scope: SearchScope }) {
  const { nameLines } = useTextScale();
  return (
    <View style={styles.list} testID="search-suggestions">
      {data.brands.length > 0 ? (
        <>
          <SectionLabel>Brands</SectionLabel>
          {data.brands.map((brand) => {
            const count = `${brand.productCount} product${brand.productCount === 1 ? '' : 's'}`;
            return (
              <View key={brand.slug} style={styles.brand}>
                <Pressable
                  onPress={() => router.push(brandPath(brand.slug) as `/brands/${string}`)}
                  accessibilityRole="link"
                  accessibilityLabel={`${brand.name}, ${count}`}
                  style={({ pressed }) => [styles.row, styles.brandRow, pressed && styles.pressed]}
                >
                  <Ring background={colors.lilacSoft}>
                    <Store size={20} color={colors.navy} strokeWidth={2} />
                  </Ring>
                  <View style={styles.grow}>
                    <Text style={type.name}>{brand.name}</Text>
                    <Text style={[type.small, styles.muted]}>{count}</Text>
                  </View>
                </Pressable>
                {/* Each category opens the brand's page narrowed to it (search-autocomplete.tsx). Beside the row, not in it, so each is reached on its own. */}
                {brand.categories.length > 0 ? (
                  <View style={styles.brandChips} testID={`brand-categories-${brand.slug}`}>
                    {brand.categories.map((category) => (
                      <Chip
                        key={category}
                        label={category}
                        role="link"
                        // Two brands may share a category: each link names its brand.
                        accessibilityLabel={`${brand.name} in ${category}`}
                        onPress={() => router.push(brandCategoryPath(brand.slug, category) as never)}
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </>
      ) : null}
      {data.products.length > 0 ? (
        <>
          <SectionLabel>Products</SectionLabel>
          {data.products.map((product, index) => (
            <Pressable
              key={product.id}
              onPress={() => router.push(productHref(product))}
              accessibilityRole="link"
              accessibilityLabel={`${product.name}, ${suggestionPrice(product)}`}
              style={({ pressed }) => [lineStyles.row, styles.row, pressed && styles.pressed]}
            >
              <ProductImage
                name={product.name}
                category={product.category}
                image={product.image}
                index={index}
                points={48}
                iconSize={20}
                style={styles.cover}
              />
              <View style={lineStyles.words}>
                <Text style={type.name} numberOfLines={nameLines}>
                  {product.name}
                </Text>
                {product.category ? <Text style={[type.small, styles.muted]}>{product.category}</Text> : null}
              </View>
              <Text style={[styles.price, lineStyles.end]}>{suggestionPrice(product)}</Text>
            </Pressable>
          ))}
        </>
      ) : null}
      <Pressable
        onPress={() => router.push(scopedSearchHref(scope, term) as never)}
        accessibilityRole="link"
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Text style={[styles.link, styles.grow]}>{`View all results for “${term}”`}</Text>
        <ArrowRightIcon size={18} color={colors.cobalt} />
      </Pressable>
    </View>
  );
}

export function SearchScreen() {
  const online = useOnline();
  const field = useRef<SearchFieldRef>(null);
  const sheet = useRef<SheetHandle>(null);
  const [text, setText] = useState('');
  const [scope, setScope] = useState<SearchScope>(null);
  const term = parseSearchTerm(text);
  const categories = useCategories();
  const brands = useBrands();
  const scopeQuery = scope?.kind === 'category' ? { category: scope.name } : scope?.kind === 'brand' ? { brand: scope.slug } : {};
  const suggestions = useSuggestions(term, scopeQuery);
  const shown = term && suggestions.data && (suggestions.data.products.length > 0 || suggestions.data.brands.length > 0) ? suggestions.data : null;

  // The Search tab opens ready to type.
  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => field.current?.focus(), 250);
      return () => clearTimeout(timer);
    }, []),
  );

  const scopeLabel =
    scope?.kind === 'category'
      ? scope.name
      : scope?.kind === 'brand'
        ? (brands.data?.find((entry) => entry.slug === scope.slug)?.name ?? scope.slug)
        : 'All products';
  const choose = (next: SearchScope) => {
    setScope(next);
    sheet.current?.close();
  };
  const submit = () => {
    if (term) router.push(scopedSearchHref(scope, term) as never);
  };
  const option = (key: string, label: string, value: SearchScope) => {
    const on = JSON.stringify(value) === JSON.stringify(scope);
    return (
      <Pressable key={key} onPress={() => choose(value)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={styles.option}>
        <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
        <Text style={styles.optionText}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <Screen
      header={
        <ScreenHeader
          title="Search"
          below={
            <View style={styles.below}>
              <SearchField ref={field} value={text} onChangeText={setText} onSubmit={submit} testID="search-field" />
              <View style={styles.scopeRow}>
                <Text style={[type.small, styles.soft]}>Search in</Text>
                <Pressable
                  onPress={() => sheet.current?.open()}
                  accessibilityRole="button"
                  accessibilityLabel={`Search in: ${scopeLabel}`}
                  hitSlop={targetSlop(40)}
                  style={styles.scopeChip}
                >
                  <Text style={styles.scopeText}>{scopeLabel}</Text>
                  <ChevronDownIcon size={16} color={colors.navy} />
                </Pressable>
              </View>
            </View>
          }
        />
      }
      testID="screen-search"
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {shown ? (
          <SuggestionList data={shown} term={term} scope={scope} />
        ) : term && online && suggestions.isFetching ? (
          <ActivityIndicator color={colors.navy} style={styles.loading} />
        ) : null}
      </ScrollView>
      <Sheet ref={sheet} title="Search in" testID="search-in-sheet">
        {option('all', 'All products', null)}
        {(categories.data ?? []).length > 0 ? <Text style={[styles.label, styles.sheetLabel]}>Categories</Text> : null}
        {(categories.data ?? []).map((entry) => option(categoryKey(entry), entry.name, { kind: 'category', name: entry.name }))}
        {(brands.data ?? []).length > 0 ? <Text style={[styles.label, styles.sheetLabel]}>Brands</Text> : null}
        {(brands.data ?? []).map((entry) => option(`b${entry.id}`, entry.name, { kind: 'brand', slug: entry.slug }))}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  below: { gap: 10 },
  scopeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.sm },
  soft: { color: colors.inkSoft },
  scopeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    maxWidth: '100%',
    paddingHorizontal: 14,
    paddingVertical: space.xs,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.inkMuted,
    flexShrink: 1,
  },
  scopeText: { ...font(700), fontSize: 14, color: colors.navy, flexShrink: 1 },
  content: { padding: 16, paddingTop: 12, paddingBottom: 24 },
  list: { borderRadius: 22, backgroundColor: colors.surface, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  sectionLabel: { backgroundColor: colors.skySoft, paddingHorizontal: 16, paddingVertical: 10 },
  label: { ...font(800), fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', color: colors.inkMuted },
  sheetLabel: { marginTop: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  pressed: { backgroundColor: colors.skySoft },
  brand: { borderTopWidth: 1, borderTopColor: colors.line },
  brandRow: { borderTopWidth: 0 },
  brandChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  grow: { flex: 1 },
  muted: { color: colors.inkMuted },
  cover: { width: 48, height: 48, borderRadius: 12 },
  price: { ...font(900), fontSize: 16, color: colors.navy },
  link: { ...font(800), fontSize: 15, color: colors.cobalt },
  loading: { marginTop: 24 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 },
  radio: { width: 22, height: 22, borderRadius: 999, borderWidth: 2, borderColor: colors.inkMuted, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.navy },
  radioDot: { width: 10, height: 10, borderRadius: 999, backgroundColor: colors.navy },
  optionText: { ...font(700), fontSize: 16, color: colors.navy, flexShrink: 1 },
});
