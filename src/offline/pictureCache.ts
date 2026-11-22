// The picture cache (NON_FUNCTIONAL "Images"): expo-image's disk cache, at most 150 MB.
// - iOS: SDWebImage's maxDiskSize, set from here at start.
// - Android: Glide's size is fixed in expo-image's native code (250 MB); the 150 MB cap needs a small
//   native change, planned for M6. Until then the 30-day rule below bounds it, as the doc allows.
// When the saved catalog is dropped (30 days unused, or a new cache schema), the pictures go too.
import { Image } from 'expo-image';
import { Platform } from 'react-native';

export const PICTURE_CACHE_MAX_BYTES = 150 * 1024 * 1024;

export function configurePictureCache(): void {
  if (Platform.OS === 'ios') Image.configureCache({ maxDiskSize: PICTURE_CACHE_MAX_BYTES });
}

export function clearPictureCache(): void {
  Image.clearDiskCache().catch(() => {
    // Nothing to do: the next start tries again only if the catalog is dropped again.
  });
}
