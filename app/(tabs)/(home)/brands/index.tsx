// Brands (/brands; SCREENS_AND_FLOWS "Brands", design 07): every active brand with products on sale,
// as tiles with the logo (or initial) and the product count; past 12, "Find a brand". No product
// pictures. Empty: "No brands yet." and Browse all products.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { userMessage } from '@/api/errors';
import { useBrands } from '@/api/queries';
import { ScreenHeader } from '@/components/AppHeader';
import { Directory } from '@/components/catalog/Directory';
import { TagIcon } from '@/components/ink/icons';
import { sizedPicture } from '@/components/product/pictureSize';
import { Screen } from '@/components/Screen';
import { Skeleton } from '@/components/ui/Skeleton';
import { MIN_TARGET } from '@/components/ui/target';
import { LoadError, OfflineNothing, Ring } from '@/components/ui/States';
import { BRAND } from '@/lib/brand';
import { brandPath, type BrandSummary } from '@/lib/brands';
import { useOnline } from '@/offline/network';
import { font } from '@/theme/fonts';
import { useTextScale } from '@/theme/textScale';
import { type } from '@/theme/type';
import { colors } from '@/theme/tokens';

/** A brand's logo, or its first letter in a circle. */
const MARK = 56;
const INITIAL_FILLS = [colors.lilacSoft, colors.mintSoft, colors.pinkSoft];

/** "1 product", "12 products" (components/ink/brand-mark.tsx). */
export function productCountLabel(count: number): string {
  return `${count} product${count === 1 ? '' : 's'}`;
}

function BrandTile({ brand, index }: { brand: BrandSummary; index: number }) {
  const { scale } = useTextScale();
  return (
    <Pressable
      onPress={() => router.push(brandPath(brand.slug) as `/brands/${string}`)}
      accessibilityRole="link"
      accessibilityLabel={`${brand.name}, ${productCountLabel(brand.productCount)}`}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      {brand.image ? (
        <View style={[styles.mark, styles.logoMark]}>
          <Image source={{ uri: sizedPicture(brand.image, 52, 'logo') }} style={styles.logo} contentFit="contain" accessible={false} />
        </View>
      ) : (
        <Ring size={Math.max(MARK, 32 * scale)} background={INITIAL_FILLS[index % INITIAL_FILLS.length]}>
          <Text style={styles.initial}>{Array.from(brand.name.trim())[0]?.toLocaleUpperCase() ?? '?'}</Text>
        </Ring>
      )}
      <Text style={[type.name, styles.center]}>{brand.name}</Text>
      <Text style={[type.small, styles.muted]}>{productCountLabel(brand.productCount)}</Text>
    </Pressable>
  );
}

export default function BrandsScreen() {
  const online = useOnline();
  const brands = useBrands();
  const listed = (brands.data ?? []).filter((brand) => brand.active !== false);
  const { columns } = useTextScale();
  const byKey = new Map(listed.map((brand) => [brand.id, brand]));
  return (
    <Screen
      header={<ScreenHeader title="Brands" sub={brands.data ? `${listed.length} ${listed.length === 1 ? 'brand' : 'brands'}` : undefined} back />}
      testID="screen-brands"
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={brands.isRefetching} onRefresh={() => void brands.refetch()} tintColor={colors.navy} colors={[colors.navy]} />
        }
      >
        {/* The website's lead (app/brands/client.tsx); the header keeps the screen's name. */}
        <Text style={[type.body, styles.soft]}>{`The brands ${BRAND.name} sells. Open one to see its products by category.`}</Text>
        {brands.isPending && online ? (
          <View style={styles.grid} testID="brands-loading">
            {[0, 1, 2, 3].map((index) => (
              <Skeleton key={index} height={140} radius={22} style={styles.cell} />
            ))}
          </View>
        ) : !brands.data && !online ? (
          <OfflineNothing onRetry={() => brands.refetch()} />
        ) : brands.isError && !brands.data ? (
          <LoadError message={userMessage(brands.error, { action: 'load the brands' })} onRetry={() => brands.refetch()} />
        ) : (
          <Directory
            noun="brand"
            items={listed.map((brand) => ({ key: brand.id, name: brand.name }))}
            emptyText="No brands yet."
            emptyIcon={<TagIcon size={34} />}
            renderItems={(items) => (
              <View style={styles.grid}>
                {items.map((item, index) => (
                  <View key={item.key} style={[styles.cell, columns === 1 && styles.wholeRow]}>
                    <BrandTile brand={byKey.get(item.key as number)!} index={index} />
                  </View>
                ))}
              </View>
            )}
          />
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 24, gap: 12 },
  soft: { color: colors.inkSoft },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '48.5%', flexGrow: 1, maxWidth: '50%' },
  wholeRow: { width: '100%', maxWidth: '100%' },
  tile: { alignItems: 'center', gap: 8, minHeight: MIN_TARGET, backgroundColor: colors.surface, borderRadius: 22, padding: 14 },
  pressed: { backgroundColor: colors.skySoft },
  mark: { width: MARK, height: MARK, borderRadius: 999, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoMark: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  logo: { width: 52, height: 52 },
  initial: { ...font(900), fontSize: 22, color: colors.navy },
  center: { textAlign: 'center' },
  muted: { color: colors.inkMuted },
});
