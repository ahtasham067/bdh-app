// "Shop by category" (design categoryTiles(); components/home/hero.tsx CategoryTiles): white tiles two
// across, each with its kind's drawing (kindFor, SCREENS_AND_FLOWS Home "Pictures") and a chevron over its
// name, at most 6 on phones; "View all" past 6; then Browse all products. As on the website, the heading
// and Browse all products stay while loading and when the categories can't be had. The section says why,
// unless Home's one notice already does (nothing at all could be loaded).
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { categoryKey, type Category } from '@/api/catalog';
import { ChevronRightIcon } from '@/components/ink/icons';
import { kindFor } from '@/components/product/kinds';
import { Button } from '@/components/ui/Button';
import { SectionHead } from '@/components/ui/SectionHead';
import { Skeleton } from '@/components/ui/Skeleton';
import { LoadError, NOT_SAVED } from '@/components/ui/States';
import { CATEGORIES_PATH, categoryPath } from '@/lib/categories';
import { font } from '@/theme/fonts';
import { useTextScale } from '@/theme/textScale';
import { type } from '@/theme/type';
import { colors } from '@/theme/tokens';

/** Tiles on a phone (the website's narrow limit). */
const PHONE_LIMIT = 6;
/** A tile with a one-line name at the default text size: padding 2 × 14, the square 40, the gap 10, the
 * line 20 and the border 2 × 1. The skeletons take it, so one-line tiles land where they were. */
const TILE_HEIGHT = 100;

/** A tile: the kind's drawing (picked by the category's name, or its place in the list) over the name. */
export function CategoryTile({ name, place, onPress }: { name: string; place: number; onPress: () => void }) {
  const kind = kindFor(name, place);
  const { nameLines } = useTextScale();
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={name} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
      <View style={styles.top}>
        <View
          style={[styles.thumb, { backgroundColor: kind.tint }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          testID={`tile-kind-${name}`}
        >
          <kind.icon size={22} color={kind.ink} strokeWidth={1.8} />
        </View>
        <ChevronRightIcon size={20} color={colors.inkMuted} />
      </View>
      <Text style={styles.name} numberOfLines={nameLines}>
        {name}
      </Text>
    </Pressable>
  );
}

interface CategoryTilesProps {
  categories: Category[];
  /** None to show yet and an answer on its way (the first, or Try again's): the skeletons. */
  loading: boolean;
  /** None saved, and offline: nothing to ask for. */
  notSaved?: boolean;
  /** None could be had: the website's message and Try again. */
  failure?: { message: string; onRetry: () => void };
  /** None could be had, and Home's notice says so for every section: the heading and Browse all only. */
  quiet?: boolean;
}

export function CategoryTiles({ categories, loading, notSaved = false, failure, quiet = false }: CategoryTilesProps) {
  const { columns } = useTextScale();
  // None on sale: no section, as on the website (showCategories).
  if (!loading && !notSaved && !failure && !quiet && categories.length === 0) return null;
  const shown = categories.slice(0, PHONE_LIMIT);
  const rows: (Category | null)[][] = [];
  for (let i = 0; i < shown.length; i += columns) rows.push(columns === 2 ? [shown[i], shown[i + 1] ?? null] : [shown[i]]);
  return (
    <View style={styles.section} testID="home-categories">
      <SectionHead
        title="Shop by category"
        more={categories.length > PHONE_LIMIT ? 'View all' : undefined}
        moreLabel={`View all ${categories.length} categories`}
        onMore={() => router.push(CATEGORIES_PATH)}
      />
      {loading ? (
        // As many as a phone shows (the website's skeletons fill the grid too).
        Array.from({ length: PHONE_LIMIT / 2 }, (_, row) => (
          <View key={row} style={styles.row} testID="category-tile-skeleton-row">
            <Skeleton height={TILE_HEIGHT} radius={24} style={styles.cell} />
            <Skeleton height={TILE_HEIGHT} radius={24} style={styles.cell} />
          </View>
        ))
      ) : notSaved ? (
        <Text style={[type.body, styles.notSaved]}>{NOT_SAVED}</Text>
      ) : failure ? (
        <LoadError message={failure.message} onRetry={failure.onRetry} />
      ) : (
        rows.map((row, rowIndex) => (
          <View key={categoryKey(row[0]!)} style={styles.row}>
            {row.map((category, index) =>
              category ? (
                <View key={categoryKey(category)} style={styles.cell}>
                  <CategoryTile
                    name={category.name}
                    place={rowIndex * columns + index}
                    onPress={() => router.push(categoryPath(category.name) as `/categories/${string}`)}
                  />
                </View>
              ) : (
                <View key={`empty-${index}`} style={styles.cell} />
              ),
            )}
          </View>
        ))
      )}
      <Button label="Browse all products" tone="outline" block onPress={() => router.push('/products')} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  cell: { flex: 1 },
  // A column, so the name has the tile's whole width (two across on a 360-point phone); it fills its cell,
  // so two tiles side by side stay the same height when one name takes two lines.
  tile: {
    flexGrow: 1,
    gap: 10,
    minHeight: TILE_HEIGHT,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 24,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  pressed: { backgroundColor: colors.skySoft },
  // As the "Shop our products" grid below says it (ShopProducts).
  notSaved: { textAlign: 'center', paddingVertical: 24, color: colors.inkMuted },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  thumb: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  name: { ...font(800), fontSize: 15, lineHeight: 20, color: colors.navy },
});
