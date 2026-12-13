// The picture cache's 150 MB cap (NON_FUNCTIONAL "Images"): iOS from JavaScript, Android through the
// expo-image patch, which must match the installed expo-image and be applied.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { PICTURE_CACHE_MAX_BYTES } from '@/offline/pictureCache';

const ROOT = path.resolve(__dirname, '../../..');
const GLIDE_MODULE = 'node_modules/expo-image/android/src/main/java/expo/modules/image/ExpoImageAppGlideModule.kt';

test('the cap is 150 MB', () => {
  expect(PICTURE_CACHE_MAX_BYTES).toBe(150 * 1024 * 1024);
});

test('Android: the patch is for the installed expo-image, and npm install applies it', () => {
  const installed = JSON.parse(readFileSync(path.join(ROOT, 'node_modules/expo-image/package.json'), 'utf8')).version;
  expect(readdirSync(path.join(ROOT, 'patches')).filter((name) => name.startsWith('expo-image+'))).toEqual([`expo-image+${installed}.patch`]);
  expect(JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).scripts.postinstall).toBe('patch-package');
});

test("Android: Glide's disk cache is built with the same 150 MB", () => {
  expect(existsSync(path.join(ROOT, GLIDE_MODULE))).toBe(true);
  const source = readFileSync(path.join(ROOT, GLIDE_MODULE), 'utf8');
  const size = source.match(/InternalCacheDiskCacheFactory\(context, (\d+)L \* 1024 \* 1024\)/);
  expect(size && Number(size[1]) * 1024 * 1024).toBe(PICTURE_CACHE_MAX_BYTES);
});
