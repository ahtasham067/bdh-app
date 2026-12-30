// The picture cache (NON_FUNCTIONAL "Images"): expo-image's disk cache, at most 150 MB.
// - iOS: SDWebImage's maxDiskSize, set from here at start.
// - Android: expo-image sets Glide's disk cache in its own native code (Glide's default, 250 MB) with no
//   setting for it, so patches/expo-image+58.0.19.patch (applied by patch-package on every npm install,
//   EAS builds included) gives it this same 150 MB. A test checks the patch is applied
//   (src/offline/__tests__/pictureCache.test.ts).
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
