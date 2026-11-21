// Which Cloudinary width a picture asks for (NON_FUNCTIONAL "Images"): only the website's own sizes,
// the smallest at least as wide as the picture shows (points × the screen's scale), 1280 at most.
// Product pictures start at 160 (the size table never asks 56 or 112 for them); brand logos use the
// brand strip's and tiles' 56, 112 and 160.
import { PixelRatio } from 'react-native';

import { cloudinaryUrl } from '@/lib/images';

const PRODUCT_WIDTHS = [160, 320, 480, 640, 960, 1280] as const;
const LOGO_WIDTHS = [56, 112, 160] as const;

export function pictureWidth(points: number, kind: 'product' | 'logo' = 'product', scale = PixelRatio.get()): number {
  const widths: readonly number[] = kind === 'logo' ? LOGO_WIDTHS : PRODUCT_WIDTHS;
  const pixels = points * scale;
  return widths.find((width) => width >= pixels) ?? widths[widths.length - 1];
}

/** The picture's URL at the width it shows at; other hosts' URLs as they are. */
export function sizedPicture(url: string, points: number, kind: 'product' | 'logo' = 'product', scale?: number): string {
  return cloudinaryUrl(url, pictureWidth(points, kind, scale));
}
