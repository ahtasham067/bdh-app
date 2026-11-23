// "Shop by category" (design categoryTiles(); components/home/hero.tsx CategoryTiles): white tiles two
// across with the name and a chevron, at most 6 on phones; "View all" past 6; then Browse all products.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { categoryKey, type Category } from '@/api/catalog';
import { ChevronRightIcon } from '@/components/ink/icons';
import { Button } from '@/components/ui/Button';
import { SectionHead } from '@/components/ui/SectionHead';
import { Skeleton } from '@/components/ui/Skeleton';
import { CATEGORIES_PATH, categoryPath } from '@/lib/categories';
import { font } from '@/theme/fonts';
import { colors } from '@/theme/tokens';

/** Tiles on a phone (the website's narrow limit). */
const PHONE_LIMIT = 6;

export function CategoryTile({ name, onPress }: { name: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={name} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
      <Text style={styles.name} numberOfLines={2}>
        {name}
      </Text>
      <ChevronRightIcon size={20} color={colors.inkMuted} />
    </Pressable>
  );
}

export function CategoryTiles({ categories, loading }: { categories: Category[]; loading: boolean }) {
  if (!loading && categories.length === 0) return null;
  const shown = categories.slice(0, PHONE_LIMIT);
  const rows: (Category | null)[][] = [];
  for (let i = 0; i < shown.length; i += 2) rows.push([shown[i], shown[i + 1] ?? null]);
  return (
    <View style={styles.section}>
      <SectionHead
        title="Shop by category"
        more={categories.length > PHONE_LIMIT ? 'View all' : undefined}
        moreLabel={`View all ${categories.length} categories`}
        onMore={() => router.push(CATEGORIES_PATH)}
      />
      {loading ? (
        <View style={styles.row}>
          <Skeleton height={60} radius={24} style={styles.cell} />
          <Skeleton height={60} radius={24} style={styles.cell} />
        </View>
      ) : (
        rows.map((row) => (
          <View key={categoryKey(row[0]!)} style={styles.row}>
            {row.map((category, index) =>
              category ? (
                <View key={categoryKey(category)} style={styles.cell}>
                  <CategoryTile name={category.name} onPress={() => router.push(categoryPath(category.name) as `/categories/${string}`)} />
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
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 60,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 24,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  pressed: { backgroundColor: colors.skySoft },
  name: { ...font(800), fontSize: 15, color: colors.navy, flexShrink: 1 },
});
