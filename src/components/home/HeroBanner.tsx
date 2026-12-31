// The banner (the website's phone layout, components/home/hero.tsx; design heroBanner()): the
// headline, the shop's words, Shop products (down to the products) and Send your list on WhatsApp,
// the return-policy line, and the collage of 3 product covers — featured products with photos first,
// then the first page's. Decorative and not tappable. No deal or WhatsApp promo card on phones.
import { ArrowRightIcon, WhatsAppIcon } from '@/components/ink/icons';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { CatalogProduct } from '@/api/catalog';
import { ProductImage } from '@/components/product/ProductImage';
import { Button } from '@/components/ui/Button';
import { isPlaceholderImage } from '@/lib/images';
import { STORE_CONTACT } from '@/lib/store-contact';
import { openExternal, openSitePage, SITE_PAGES } from '@/navigation/links';
import { font } from '@/theme/fonts';
import { HEADING_SCALE, type } from '@/theme/type';
import { colors, shadowCard } from '@/theme/tokens';

/** The collage: featured products with photos first, then the first page's (app/page-client.tsx). */
/** The hero's paragraph (the website's home hero), also on About BDH. */
export const HERO_TEXT =
  'Everything on your school and office list, in one place: pens, paper, files, art supplies and everyday essentials from your neighbourhood store. Get it delivered to your door, or send us your list on WhatsApp.';

export function showcaseOf(featured: CatalogProduct[], firstPage: CatalogProduct[]): CatalogProduct[] {
  const pool = [...featured, ...firstPage.filter((product) => !featured.some((item) => item.id === product.id))];
  return [...pool.filter((product) => !isPlaceholderImage(product.image)), ...pool.filter((product) => isPlaceholderImage(product.image))].slice(0, 3);
}

const COLLAGE = [
  { left: 60, top: 0, width: 140, height: 104, rotate: '5deg' },
  { left: 0, top: 70, width: 130, height: 100, rotate: '-6deg' },
  { right: 0, top: 76, width: 124, height: 96, rotate: '4deg' },
] as const;
const FALLBACK_NAMES = ['Markers', 'Notebook', 'Paper'];

export function HeroBanner({ showcase, onShopProducts }: { showcase: CatalogProduct[]; onShopProducts: () => void }) {
  return (
    <View style={styles.banner}>
      {/* The banner's fill: white into pink (160°), as --color-banner-1 / -2 / -3. */}
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="banner" x1="0.33" y1="0" x2="0.67" y2="1">
            <Stop offset="0" stopColor={colors.surface} />
            <Stop offset="0.55" stopColor={colors.banner2} />
            <Stop offset="1" stopColor={colors.banner3} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#banner)" />
      </Svg>
      <Text style={styles.pill}>{STORE_CONTACT.shortAddress}</Text>
      <Text style={[type.hero, styles.title]} accessibilityRole="header" maxFontSizeMultiplier={HEADING_SCALE}>
        Your stationery shop <Text style={styles.highlight}>in Sahiwal</Text>
      </Text>
      <Text style={[type.body, styles.soft]}>{HERO_TEXT}</Text>
      <View style={styles.buttons}>
        <Button label="Shop products" size="lg" block onPress={onShopProducts} iconAfter={<ArrowRightIcon size={18} />} />
        <Button
          label="Send your list on WhatsApp"
          tone="outline"
          size="lg"
          block
          onPress={() => openExternal(STORE_CONTACT.whatsappUrl)}
          icon={<WhatsAppIcon size={19} />}
        />
      </View>
      <Text style={[type.small, styles.soft, styles.returns]}>
        Not satisfied with your purchase? You can return eligible items according to our{' '}
        <Text style={styles.link} accessibilityRole="link" onPress={() => openSitePage(SITE_PAGES.returnPolicy)}>
          return policy
        </Text>
        .
      </Text>
      <View style={styles.collage} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {COLLAGE.map((place, index) => {
          const product = showcase[index];
          const { rotate, ...box } = place;
          return (
            <View key={index} style={[styles.collageCard, box, { transform: [{ rotate }] }]}>
              <ProductImage
                name={product?.name ?? FALLBACK_NAMES[index]}
                category={product?.category}
                image={product?.image}
                index={index}
                points={place.width}
                iconSize={40}
                style={styles.collageWell}
              />
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    ...font(800),
    fontSize: 13,
    lineHeight: 18,
    alignSelf: 'flex-start',
    color: colors.navy,
    backgroundColor: colors.butter,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 12,
    overflow: 'hidden',
  },
  banner: { borderRadius: 28, paddingVertical: 22, paddingHorizontal: 18, overflow: 'hidden', backgroundColor: colors.banner2, ...shadowCard },
  title: { marginBottom: 10 },
  highlight: { backgroundColor: colors.surface },
  soft: { color: colors.inkSoft },
  buttons: { gap: 10, marginTop: 16 },
  returns: { marginTop: 12 },
  link: { ...font(800), color: colors.cobalt, textDecorationLine: 'underline' },
  collage: { position: 'relative', width: 280, height: 180, marginTop: 14, alignSelf: 'center' },
  collageCard: { position: 'absolute', borderRadius: 22, backgroundColor: colors.surface, padding: 8, ...shadowCard },
  collageWell: { flex: 1, borderRadius: 16 },
});
