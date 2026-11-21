// "Shop by brand" (components/home/brand-strip.tsx, lib/brand-strip.ts): brands with products, most
// first; the phone tier's 4 chips everywhere (tablets too), each with its logo (28 pt) or name, then
// "+N more" (N = brands − 4) to Brands. No brands with products: nothing at all.
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { sizedPicture } from '@/components/product/pictureSize';
import { BrandLogo, Chip } from '@/components/ui/Chip';
import { SectionHead } from '@/components/ui/SectionHead';
import { brandStripPlan, overflowLabel, stripBrands } from '@/lib/brand-strip';
import { brandPath, BRANDS_PATH, type BrandSummary } from '@/lib/brands';

/** The phone tier of BRAND_STRIP_TIERS: 4 chips. */
export function phoneStrip(brands: BrandSummary[] | null | undefined) {
  const listed = stripBrands(brands);
  const phone = brandStripPlan(listed.length).find((tier) => tier.tier === 'phone');
  const shown = phone?.shown ?? 4;
  return { chips: listed.slice(0, shown), more: phone?.more ?? Math.max(0, listed.length - shown) };
}

export function BrandStrip({ brands }: { brands: BrandSummary[] | null | undefined }) {
  const { chips, more } = phoneStrip(brands);
  if (chips.length === 0) return null;
  const label = more > 0 ? overflowLabel(more) : null;
  return (
    <View style={styles.section} testID="brand-strip">
      <SectionHead title="Shop by brand" />
      <View style={styles.chips}>
        {chips.map((brand) => (
          <Chip
            key={brand.id}
            label={brand.name}
            variant="brand"
            leading={
              brand.image ? (
                <BrandLogo>
                  <Image source={{ uri: sizedPicture(brand.image, 28, 'logo') }} style={styles.logo} contentFit="contain" accessible={false} />
                </BrandLogo>
              ) : undefined
            }
            onPress={() => router.push(brandPath(brand.slug) as `/brands/${string}`)}
          />
        ))}
        {label ? (
          <Chip label={label.text} variant="more" accessibilityLabel={label.ariaLabel} onPress={() => router.push(BRANDS_PATH)} testID="brand-strip-more" />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  logo: { width: 28, height: 28 },
});
