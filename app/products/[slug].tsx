// Product (/products/<slug>; SCREENS_AND_FLOWS "Product"; designs 10, 10b–10h, 44, 45, 46; the
// website's app/products/[id]/client.tsx): the gallery, category · brand, the name, the wishlist
// button, the picker (price, size, buy as, color, stock), "or" Order on WhatsApp / Call to order /
// Share, About this product, Store hours and Related products; the stepper and Add to cart stay in a
// bar at the bottom. Offline it shows the details saved on the phone, and Add to cart still works
// (the cart is on the phone and is re-priced at checkout).
import { router, useLocalSearchParams } from 'expo-router';
import Package from 'lucide-react-native/icons/package';
import Share2 from 'lucide-react-native/icons/share-2';
import { useState } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CatalogProduct } from '@/api/catalog';
import { ApiError, userMessage } from '@/api/errors';
import { useProduct, useRelated, useSettings } from '@/api/queries';
import { ScreenHeader } from '@/components/AppHeader';
import { HoursCard } from '@/components/home/HomeSections';
import { PhoneIcon, WhatsAppIcon } from '@/components/ink/icons';
import { Gallery } from '@/components/product/Gallery';
import { ProductCard } from '@/components/product/ProductCard';
import { AddRow, PickerChoices } from '@/components/product/PurchasePicker';
import { usePurchase } from '@/components/product/usePurchase';
import { WishlistButton } from '@/components/product/WishlistHeart';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { SectionHead } from '@/components/ui/SectionHead';
import { Skeleton, SkeletonCard } from '@/components/ui/Skeleton';
import { ButtonRow } from '@/components/ui/ButtonRow';
import { EmptyState, LoadError, OfflineNothing } from '@/components/ui/States';
import { targetSlop } from '@/components/ui/target';
import { BRAND } from '@/lib/brand';
import { brandPath } from '@/lib/brands';
import { categoryPath } from '@/lib/categories';
import { formatCurrency } from '@/lib/currency';
import { descriptionBlocks } from '@/lib/description';
import { DEFAULT_STORE_HOURS, storedStoreHours } from '@/lib/store-hours';
import { STORE_CONTACT } from '@/lib/store-contact';
import { openExternal, siteUrl } from '@/navigation/links';
import { useOnline } from '@/offline/network';
import { font } from '@/theme/fonts';
import { HEADING_SCALE, type } from '@/theme/type';
import { colors } from '@/theme/tokens';

const LOAD_PRODUCT = { action: 'load this product' };
/** The "category · brand" line's height, and each link's least width (a short name such as "BIC" too); the
 * slop brings each link to 48 × 48 (4 points across, so the two links' slops don't meet over the dot). */
const CAPS_LINE = 20;
const CAPS_MIN_WIDTH = 40;
const CAPS_SLOP = targetSlop(CAPS_LINE, CAPS_MIN_WIDTH);

/** "Hi, I'm interested in: Pencil (HB, pack of 10) (₨230)" (the website's WhatsApp order). */
export function whatsappMessage(name: string, summary: string, price: number | undefined): string {
  return `Hi, I'm interested in: ${name}${summary ? ` (${summary})` : ''}${price !== undefined ? ` (${formatCurrency(price)})` : ''}`;
}

/** A description as the website shows it: bullet and numbered lines as lists, other lines as paragraphs. */
function Description({ text }: { text: string }) {
  const blocks = descriptionBlocks(text);
  if (blocks.length === 0) return null;
  return (
    <View style={styles.description}>
      {blocks.map((block, index) =>
        block.kind === 'paragraph' ? (
          <Text key={index} style={styles.descriptionText}>
            {block.lines.join('\n')}
          </Text>
        ) : (
          <View key={index} style={styles.list} accessibilityRole="list">
            {block.items.map((item, at) => (
              <View key={at} style={styles.listItem}>
                <Text style={[styles.descriptionText, styles.marker]}>{block.ordered ? `${at + 1}.` : '•'}</Text>
                <Text style={[styles.descriptionText, styles.grow]}>{item}</Text>
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  );
}

function Related({ product }: { product: CatalogProduct }) {
  const related = useRelated(product.id);
  // Offline with no related list saved (one is kept 3 days, its product 7): no section, rather than
  // cards that wait for the connection. It comes back with the connection.
  if (related.isPending && related.isPaused) return null;
  if (related.isPending) {
    return (
      <View style={styles.section}>
        <SectionHead title="Related products" />
        <View style={styles.row}>
          <SkeletonCard style={styles.grow} />
          <SkeletonCard style={styles.grow} />
        </View>
      </View>
    );
  }
  const products = related.data ?? [];
  if (products.length === 0) {
    return (
      <View style={[styles.section, styles.center]}>
        <Text style={[type.body, styles.muted]}>No related products found.</Text>
        {product.category ? (
          <Button
            label={`View all ${product.category} products`}
            tone="outline"
            size="lg"
            onPress={() => router.navigate(categoryPath(product.category!) as never)}
          />
        ) : null}
      </View>
    );
  }
  return (
    <View style={styles.section} testID="related-products">
      <SectionHead title="Related products" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail} style={styles.railScroll}>
        {products.map((entry, index) => (
          <ProductCard key={entry.id} product={entry} index={index} layout="rail" />
        ))}
      </ScrollView>
    </View>
  );
}

function ProductDetails({ product }: { product: CatalogProduct }) {
  const { bottom } = useSafeAreaInsets();
  const purchase = usePurchase(product);
  const settings = useSettings();
  const hours = settings.data?.storeHours ? storedStoreHours(settings.data.storeHours) : DEFAULT_STORE_HOURS;
  const link = siteUrl(`/products/${product.slug || product.id}`);
  const share = async () => {
    try {
      await Share.share({ title: product.name, message: link ? `Check out ${product.name} at ${BRAND.name}\n${link}` : product.name, url: link ?? undefined });
    } catch {
      // Closing the share sheet: nothing to do.
    }
  };
  return (
    <>
      <ScrollView contentContainerStyle={styles.content} testID="product-details">
        <Gallery name={product.name} category={product.category} image={product.image} images={product.images} />
        <View style={styles.titleBox}>
          {/* "category · brand", each a link with its own 48-point target (a link inside a Text can't have one).
              The category opens its list, as the website's breadcrumb does; the brand its page. */}
          {product.category || product.brand ? (
            <View style={styles.capsRow}>
              {product.category ? (
                <Pressable
                  onPress={() => router.navigate(categoryPath(product.category!) as never)}
                  accessibilityRole="link"
                  accessibilityLabel={product.category}
                  hitSlop={CAPS_SLOP}
                  style={styles.capsTarget}
                  testID="product-category-link"
                >
                  <Text style={[styles.caps, styles.capsLink]}>{product.category}</Text>
                </Pressable>
              ) : null}
              {product.category && product.brand ? (
                <Text style={styles.caps} accessibilityElementsHidden importantForAccessibility="no">
                  ·
                </Text>
              ) : null}
              {product.brand ? (
                <Pressable
                  onPress={() => router.navigate(brandPath(product.brand!.slug) as `/brands/${string}`)}
                  accessibilityRole="link"
                  accessibilityLabel={product.brand.name}
                  hitSlop={CAPS_SLOP}
                  style={styles.capsTarget}
                  testID="product-brand-link"
                >
                  <Text style={[styles.caps, styles.capsLink]}>{product.brand.name}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          <Text style={[type.hero, styles.name]} accessibilityRole="header" maxFontSizeMultiplier={HEADING_SCALE}>
            {product.name}
          </Text>
          <WishlistButton product={product} />
        </View>
        <PickerChoices purchase={purchase} />
        <View style={styles.orders}>
          <View style={styles.or} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={styles.rule} />
            <Text style={[type.small, styles.muted]}>or</Text>
            <View style={styles.rule} />
          </View>
          <Button
            label="Order on WhatsApp"
            size="lg"
            block
            icon={<WhatsAppIcon size={20} color={colors.navy} />}
            onPress={() =>
              openExternal(`${STORE_CONTACT.whatsappUrl}?text=${encodeURIComponent(whatsappMessage(product.name, purchase.summary, purchase.offer?.price))}`)
            }
          />
          <ButtonRow>
            <Button
              label="Call to order"
              tone="outline"
              size="lg"
              block
              icon={<PhoneIcon size={20} color={colors.navy} />}
              onPress={() => openExternal(STORE_CONTACT.phoneHref)}
            />
            <Button
              label="Share"
              tone="outline"
              size="lg"
              block
              icon={<Share2 size={20} color={colors.navy} strokeWidth={1.8} />}
              onPress={() => void share()}
            />
          </ButtonRow>
        </View>
        {product.description ? (
          <View style={styles.about}>
            <Text style={styles.aboutTitle} accessibilityRole="header">
              About this product
            </Text>
            <Description text={product.description} />
          </View>
        ) : null}
        <HoursCard hours={hours} showNote />
        <Related product={product} />
      </ScrollView>
      <View style={[styles.sticky, { paddingBottom: Math.max(bottom, 12) }]}>
        <AddRow purchase={purchase} />
      </View>
    </>
  );
}

function LoadingProduct() {
  return (
    <View style={styles.content} testID="product-loading">
      <Skeleton height={260} radius={28} />
      <Skeleton height={24} width={160} />
      <View style={styles.row}>
        <Skeleton height={44} width={110} radius={999} />
        <Skeleton height={44} width={90} radius={999} />
        <Skeleton height={44} width={120} radius={999} />
      </View>
      <Skeleton height={24} width={180} />
    </View>
  );
}

export default function ProductScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const online = useOnline();
  const product = useProduct(String(slug ?? ''));
  const answered404 = product.error instanceof ApiError && product.error.status === 404;
  // A 404 seen on this screen stays until the product itself comes back: a later refresh that fails (a 500,
  // a time-out) doesn't bring back the saved copy of a product that is gone. Kept as React keeps what a
  // render saw (react.dev "Storing information from previous renders").
  const key = String(slug ?? '');
  const [gone, setGone] = useState<{ slug: string; at: number } | null>(null);
  if (answered404 && (gone?.slug !== key || gone.at !== product.errorUpdatedAt)) setGone({ slug: key, at: product.errorUpdatedAt });
  const goneAt = gone?.slug === key ? gone.at : 0;
  const notFound = answered404 || (goneAt > 0 && product.dataUpdatedAt < goneAt);
  return (
    <Screen header={<ScreenHeader title={notFound ? '' : (product.data?.name ?? '')} back />} testID="screen-product">
      {/* A 404 first: a saved product deleted since is gone, not shown from the saved copy (TEST_PLAN
          "Product not found"). */}
      {notFound ? (
        <View style={styles.content}>
          <EmptyState
            icon={<Package size={34} color={colors.navy} strokeWidth={2} />}
            title="Product not found"
            text="This product is no longer available."
            testID="product-not-found"
          >
            <Button label="Shop products" size="lg" onPress={() => router.replace('/products')} />
            <Button label="Go to the home page" tone="outline" size="lg" onPress={() => router.replace('/')} />
          </EmptyState>
        </View>
      ) : product.data ? (
        <ProductDetails key={product.data.id} product={product.data} />
      ) : product.isPending && online ? (
        <LoadingProduct />
      ) : !online ? (
        <View style={styles.content}>
          <OfflineNothing onRetry={() => void product.refetch()} />
        </View>
      ) : (
        <View style={styles.content}>
          <LoadError message={userMessage(product.error, LOAD_PRODUCT)} onRetry={() => void product.refetch()} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 24, gap: 22 },
  titleBox: { gap: 8 },
  capsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  capsTarget: { minHeight: CAPS_LINE, minWidth: CAPS_MIN_WIDTH, justifyContent: 'center' },
  caps: { ...font(800), fontSize: 14, lineHeight: CAPS_LINE, letterSpacing: 0.8, textTransform: 'uppercase', color: colors.inkMuted },
  // Both links look like the website's brand link.
  capsLink: { color: colors.cobalt, textDecorationLine: 'underline' },
  name: { color: colors.navy },
  orders: { gap: 12 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rule: { flex: 1, height: 1, backgroundColor: colors.line },
  row: { flexDirection: 'row', gap: 10 },
  grow: { flex: 1 },
  about: { gap: 8 },
  aboutTitle: { ...font(800), fontSize: 17, color: colors.navy },
  description: { gap: 12 },
  descriptionText: { ...font(500), fontSize: 16, lineHeight: 25, color: colors.inkSoft },
  list: { gap: 4 },
  listItem: { flexDirection: 'row', gap: 8, paddingLeft: 4 },
  marker: { color: colors.inkMuted, minWidth: 16 },
  section: { gap: 10 },
  center: { alignItems: 'center', paddingVertical: 16 },
  muted: { color: colors.inkMuted },
  rail: { gap: 12, paddingHorizontal: 16 },
  railScroll: { marginHorizontal: -16 },
  sticky: { paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line },
});
