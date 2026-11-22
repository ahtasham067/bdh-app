// A product's picture well (the website's ProductImage; SCREENS_AND_FLOWS "Product pictures"): the
// kind's tint and drawing, covered by the photo once it has loaded. No picture, a failed or missing
// file, or one not saved offline: the drawing stays — no error text, no broken image, no retry loop.
// Sized from Cloudinary at the width it shows at; a recycled list cell never flashes another
// product's picture (recyclingKey).
import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { productKind } from '@/components/product/kinds';
import { sizedPicture } from '@/components/product/pictureSize';
import { isPlaceholderImage } from '@/lib/images';

export interface ProductImageProps {
  name: string;
  category?: string | null;
  /** The cover (or a line's saved picture); a made-up `/products/…` path or null is no picture. */
  image?: string | null;
  /** Grid position, so products whose kind can't be told from their name vary their tint. */
  index?: number;
  /** How wide it shows, in points: picks the Cloudinary width. */
  points: number;
  /** The drawing's size. */
  iconSize?: number;
  /** Load first (the product screen's cover, the first row of cards). */
  priority?: boolean;
  /** The picture's accessible label; none (decorative) when the name is next to it. */
  label?: string;
  /** Dimmed (the wishlist's "No longer available"). */
  dimmed?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Overlays: tags, the out-of-stock veil. */
  children?: ReactNode;
  testID?: string;
  /** The photo arrived (the gallery then loads the next one). */
  onLoad?: () => void;
  /** The photo failed (or isn't saved offline): the placeholder stays, and the gallery drops its zoom hint. */
  onFailed?: () => void;
}

export function ProductImage({
  name,
  category,
  image,
  index = 0,
  points,
  iconSize = 52,
  priority = false,
  label,
  dimmed = false,
  style,
  children,
  testID,
  onLoad,
  onFailed,
}: ProductImageProps) {
  const [failed, setFailed] = useState<string | null>(null);
  const kind = productKind(name, category, index);
  const showPhoto = !isPlaceholderImage(image) && failed !== image;
  return (
    <View
      style={[styles.well, { backgroundColor: kind.tint }, style]}
      accessible={Boolean(label)}
      accessibilityRole={label ? 'image' : undefined}
      accessibilityLabel={label}
      testID={testID}
    >
      <View style={[styles.center, dimmed && styles.dimmed]}>
        <kind.icon size={iconSize} color={kind.ink} strokeWidth={iconSize >= 60 ? 1.2 : 1.4} />
      </View>
      {showPhoto ? (
        <Image
          source={{ uri: sizedPicture(image!, points) }}
          recyclingKey={image!}
          cachePolicy="memory-disk"
          contentFit="cover"
          priority={priority ? 'high' : 'normal'}
          transition={0}
          onLoad={onLoad}
          onError={() => {
            setFailed(image!);
            onFailed?.();
          }}
          style={[StyleSheet.absoluteFill, dimmed && styles.dimmed]}
          accessible={false}
          testID={testID ? `${testID}-photo` : undefined}
        />
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  well: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  dimmed: { opacity: 0.5 },
});
