// The wishlist (/wishlist; SCREENS_AND_FLOWS "Wishlist", designs 33 and 42; the website's
// app/wishlist/client.tsx): up to 100 saved products, as the shop lists them now (GET /api/products
// ?ids=…): price, Add to cart or the choice to make, and the heart that removes them, with Undo.
// Saved products the shop no longer lists say "No longer available", their saved picture dimmed, with
// Remove. Offline, or when the prices can't be loaded, the saved entries stay listed as saved.
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { announce } from '@/a11y/announce';
import type { CatalogProduct } from '@/api/catalog';
import { userMessage } from '@/api/errors';
import { useProductsByIds } from '@/api/queries';
import { ScreenHeader } from '@/components/AppHeader';
import { HeartIcon } from '@/components/ink/icons';
import { ProductCard } from '@/components/product/ProductCard';
import { ProductImage } from '@/components/product/ProductImage';
import { WishlistHeart } from '@/components/product/WishlistHeart';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState } from '@/components/ui/States';
import { Pill, type PillTone } from '@/components/ui/Tag';
import { useOnline } from '@/offline/network';
import { font } from '@/theme/fonts';
import { useTextScale } from '@/theme/textScale';
import { type } from '@/theme/type';
import { colors } from '@/theme/tokens';
import {
  availability,
  removeFromWishlist,
  restoreWishlistEntry,
  useWishlist,
  variantSummary,
  type Availability,
  type WishlistEntry,
} from '@/wishlist/wishlist';

const LOAD_WISHLIST = { action: 'load your wishlist' };
const AVAILABILITY_TONE: Record<Availability, PillTone> = { 'In stock': 'green', 'Some sizes out of stock': 'amber', 'Out of stock': 'rose' };

/** What a saved product comes in, and whether it can be bought now (the website's SavedDetails). */
function SavedDetails({ product }: { product: CatalogProduct }) {
  const summary = variantSummary(product);
  const status = availability(product);
  return (
    <View style={styles.details}>
      <Pill label={status} tone={AVAILABILITY_TONE[status]} />
      {summary ? <Text style={[type.small, styles.muted]}>{summary}</Text> : null}
    </View>
  );
}

/** A saved product as it was saved: the shop no longer lists it (`gone`), or its prices couldn't be loaded. */
function SavedRow({ entry, index, gone, onRemove }: { entry: WishlistEntry; index: number; gone: boolean; onRemove: () => void }) {
  const { columns, nameLines } = useTextScale();
  return (
    <View style={styles.row} testID={`wishlist-saved-${entry.productId}`}>
      <ProductImage
        name={entry.name}
        image={entry.image}
        index={index}
        points={72}
        iconSize={34}
        dimmed={gone}
        style={[styles.cover, columns === 1 && styles.coverSmall]}
      />
      <View style={styles.grow}>
        <Text style={[type.name, gone && styles.soft]} numberOfLines={nameLines}>
          {entry.name}
        </Text>
        {gone ? (
          <>
            <Text style={[type.small, styles.muted]}>No longer available</Text>
            <Button label="Remove" tone="outline" size="sm" accessibilityLabel={`Remove ${entry.name} from wishlist`} onPress={onRemove} style={styles.start} />
          </>
        ) : null}
      </View>
      {gone ? null : <WishlistHeart product={{ id: entry.productId, name: entry.name, slug: entry.slug, image: entry.image }} />}
    </View>
  );
}

export function WishlistScreen() {
  const online = useOnline();
  const entries = useWishlist();
  const ids = entries.map((entry) => entry.productId);
  const live = useProductsByIds(ids);
  const products = new Map((live.data ?? []).map((product) => [product.id, product]));
  // What the answer covered: a product it didn't list is no longer sold.
  const answered = live.isSuccess && !live.isPlaceholderData;

  // A product just taken off (its heart, or Remove), for Undo.
  const [removed, setRemoved] = useState<{ entry: WishlistEntry; index: number } | null>(null);
  const [previous, setPrevious] = useState(entries);
  if (previous !== entries) {
    const gone = previous.filter((entry) => !entries.some((current) => current.productId === entry.productId));
    setPrevious(entries);
    if (gone.length === 1) setRemoved({ entry: gone[0], index: previous.indexOf(gone[0]) });
    else if (entries.length > previous.length) setRemoved(null);
  }
  const remove = (productId: number) => removeFromWishlist(productId);
  const undo = () => {
    if (!removed) return;
    restoreWishlistEntry(removed.entry, removed.index);
    setRemoved(null);
  };

  const sub = entries.length > 0 ? `${entries.length} saved ${entries.length === 1 ? 'product' : 'products'}` : undefined;
  return (
    <Screen header={<ScreenHeader title="Your wishlist" sub={sub} back />} testID="screen-wishlist">
      <ScrollView contentContainerStyle={styles.content}>
        {removed ? (
          <Notice tone="info">
            <Text>
              {`Removed “${removed.entry.name}” from your wishlist. `}
              <Text style={styles.link} accessibilityRole="button" onPress={undo}>
                Undo
              </Text>
            </Text>
          </Notice>
        ) : null}
        {live.isError && online ? (
          <Notice tone="error" announce={userMessage(live.error, LOAD_WISHLIST)}>
            <Text>
              {`${userMessage(live.error, LOAD_WISHLIST)} `}
              <Text style={styles.link} accessibilityRole="button" onPress={() => void live.refetch()}>
                Try again
              </Text>
            </Text>
          </Notice>
        ) : null}
        {entries.length === 0 ? (
          <EmptyState
            icon={<HeartIcon size={30} color={colors.navy} />}
            title="Your wishlist is empty"
            text="Tap the heart on any product to save it for later."
            testID="wishlist-empty"
          >
            <Button label="Back to shopping" size="lg" onPress={() => router.navigate('/products')} />
          </EmptyState>
        ) : live.isPending && online ? (
          <View style={styles.list} accessibilityLabel="Loading your wishlist...">
            <Text style={[type.body, styles.muted]}>Loading your wishlist...</Text>
            {entries.slice(0, 3).map((entry) => (
              <Skeleton key={entry.productId} height={122} radius={22} />
            ))}
          </View>
        ) : (
          <View style={styles.list} accessibilityLabel="Saved products">
            {entries.map((entry, index) => {
              const product = products.get(entry.productId);
              if (product) {
                return <ProductCard key={entry.productId} product={product} index={index} layout="list" details={<SavedDetails product={product} />} />;
              }
              return (
                <SavedRow
                  key={entry.productId}
                  entry={entry}
                  index={index}
                  gone={answered}
                  onRemove={() => {
                    remove(entry.productId);
                    // The heart's words; the Undo notice that follows says nothing (it is info).
                    announce(`${entry.name} removed from your wishlist`);
                  }}
                />
              );
            })}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 24, gap: 12 },
  list: { gap: 12 },
  details: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, rowGap: 6, paddingTop: 4 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 12, borderRadius: 22, backgroundColor: colors.surface },
  cover: { width: 72, height: 72, borderRadius: 16 },
  coverSmall: { width: 48, height: 48 },
  grow: { flex: 1, gap: 4 },
  start: { alignSelf: 'flex-start', marginTop: 4 },
  muted: { color: colors.inkMuted },
  soft: { color: colors.inkSoft },
  link: { ...font(800), color: colors.cobalt, textDecorationLine: 'underline' },
});
