// Vendored from bdh lib/logo-mark.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// The logo mark, "BDH" (lib/brand.ts), drawn as strokes on a 64×64 grid: the app icons and favicons
// (scripts/pwa/icons.ts), the share image (scripts/pwa/og-image.ts) and the offline page
// (lib/offline-page.ts) can't load web fonts. White letters on the pastel palette's navy.

export const MARK_NAVY = '#1E2A78';

/** B, D and H, each 24 units tall, side by side from x 10 to 54. */
const STROKES = [
  // B: the stem, then the upper and the slightly wider lower bowl.
  'M10 20V44',
  'M10 20H16C19.8 20 21.6 22.4 21.6 25.6C21.6 28.8 19.8 31.4 16 31.4H10',
  'M10 31.4H17C21 31.4 22.8 34.2 22.8 37.7C22.8 41.2 21 44 17 44H10',
  // D: the stem and the bowl.
  'M28.4 20V44',
  'M28.4 20H31.2C36.2 20 38.8 24.6 38.8 32C38.8 39.4 36.2 44 31.2 44H28.4',
  // H: two stems and the bar.
  'M44.4 20V44',
  'M54 20V44',
  'M44.4 32H54',
].join(' ');

/** The letters as one path, in `color` (white on the navy tile; black for Safari's pinned tab). */
export function markPath(color = '#FFFFFF'): string {
  return `<path d="${STROKES}" fill="none" stroke="${color}" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>`;
}

/** The navy tile with the letters: rounded (radius 14 of 64) unless `rounded` is false (iOS rounds its own). */
export function markTile(size: number, { rounded = true, scale = 1 }: { rounded?: boolean; scale?: number } = {}): string {
  const letters = scale === 1 ? markPath() : `<g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${markPath()}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><rect width="64" height="64"${rounded ? ' rx="14"' : ''} fill="${MARK_NAVY}"/>${letters}</svg>`;
}
