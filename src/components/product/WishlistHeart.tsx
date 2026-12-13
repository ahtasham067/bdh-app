// The heart that saves a product to the wishlist, or takes it off (the website's WishlistButton).
// Saved, it is filled in the sale red. Each change is read out; a full wishlist says so for 4 s.
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { HeartIcon } from '@/components/ink/icons';
import { Button } from '@/components/ui/Button';
import { targetSlop } from '@/components/ui/target';
import { font } from '@/theme/fonts';
import { colors, shadowCard } from '@/theme/tokens';
import { inWishlist, toggleWishlist, useWishlist, WISHLIST_FULL_MESSAGE, type WishlistProduct } from '@/wishlist/wishlist';

function useToggle(product: WishlistProduct) {
  const saved = inWishlist(useWishlist(), product.id);
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!full) return;
    const timer = setTimeout(() => setFull(false), 4000);
    return () => clearTimeout(timer);
  }, [full]);
  const toggle = () => {
    const result = toggleWishlist(product);
    setFull(result === 'full');
    if (result === 'added') AccessibilityInfo.announceForAccessibility(`${product.name} saved to your wishlist`);
    else if (result === 'removed') AccessibilityInfo.announceForAccessibility(`${product.name} removed from your wishlist`);
    else AccessibilityInfo.announceForAccessibility(WISHLIST_FULL_MESSAGE);
  };
  return { saved, full, toggle };
}

/** The round heart on a card's picture (36 pt circle, 48 pt target). */
export function WishlistHeart({ product, style }: { product: WishlistProduct; style?: StyleProp<ViewStyle> }) {
  const { saved, full, toggle } = useToggle(product);
  return (
    <View style={style}>
      <Pressable
        onPress={toggle}
        hitSlop={targetSlop(36)}
        accessibilityRole="button"
        accessibilityLabel={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
        accessibilityState={{ selected: saved }}
        style={styles.heart}
        testID={`heart-${product.id}`}
      >
        <HeartIcon size={18} strokeWidth={2} color={saved ? colors.sale : colors.navy} fill={saved ? colors.sale : 'none'} />
      </Pressable>
      {full ? (
        <Text style={styles.full} accessibilityRole="alert">
          {WISHLIST_FULL_MESSAGE}
        </Text>
      ) : null}
    </View>
  );
}

/** The product screen's "Save to wishlist" / "Remove from wishlist" (design 10-product). */
export function WishlistButton({ product }: { product: WishlistProduct }) {
  const { saved, full, toggle } = useToggle(product);
  return (
    <View style={styles.labelled}>
      <Button
        label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
        tone="outline"
        onPress={toggle}
        icon={<HeartIcon size={20} strokeWidth={2} color={saved ? colors.sale : colors.navy} fill={saved ? colors.sale : 'none'} />}
        testID="product-wishlist"
      />
      {full ? (
        <Text style={styles.fullInline} accessibilityRole="alert">
          {WISHLIST_FULL_MESSAGE}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  heart: { width: 36, height: 36, borderRadius: 999, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  full: {
    position: 'absolute',
    top: 42,
    right: 0,
    width: 176,
    ...font(700),
    fontSize: 12,
    lineHeight: 16,
    color: colors.sale,
    backgroundColor: colors.surface,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 8,
    paddingHorizontal: 10,
    zIndex: 10,
    ...shadowCard,
  },
  labelled: { gap: 8 },
  fullInline: { ...font(700), fontSize: 13, color: colors.sale },
});
