// The design system's tokens: the website's pastel storefront (bdh app/theme-pastel.css and
// app/globals.css), as rendered into docs/spec/design/src/generated/tokens.js. Only these colours
// exist in the app (colour lock: src/theme/__tests__/tokens.test.ts). Light only.

/** Every colour, each one a website token (`cssToken` names it). */
export const colors = {
  // Core palette
  navy: '#1e2a78',
  blue: '#2f4a9e',
  sky: '#dcebf7',
  skySoft: '#eef5fc',
  pink: '#fadadd',
  pinkSoft: '#fdeef0',
  pinkLine: '#efa3b3',
  butter: '#ffe9a8',
  butterPressed: '#ffdc78',
  butterSoft: '#fff5d6',
  mintSoft: '#dff4ea',
  lilacSoft: '#ece6fb',
  // Roles
  surface: '#ffffff',
  inkSoft: '#2f3b86',
  inkMuted: '#505a94',
  cobalt: '#2d41a8',
  navyPressed: '#2a378f',
  onHeaderMuted: '#4a5594',
  onDeep: '#f4f7ff',
  onDeepMuted: '#dce7fa',
  onNavyMuted: '#dce6ff',
  line: '#d3e2f2',
  lineStrong: '#afc5e2',
  tintBrandLine: '#f6cbd3',
  banner2: '#fff4f6',
  banner3: '#fde3e8',
  chevron: '#8c9bc9',
  scrim: '#141a44',
  // Status (the website's notice tones)
  sale: '#b23a2e',
  tintRose: '#f9e3e0',
  tintRoseLine: '#ebc4be',
  tintGreen: '#e3efe8',
  tintGreenInk: '#2f7a55',
  tintGreenLine: '#c3dccd',
  tintBlue: '#e7edf8',
  tintBlueInk: '#2f5bb7',
  tintBlueLine: '#c9d6ee',
  tintAmber: '#fbf0d6',
  tintAmberInk: '#8a5f0f',
  tintAmberLine: '#ebd39a',
  tintViolet: '#eee6f6',
  tintVioletInk: '#6d4ca8',
  tintSky: '#e3f1fa',
  tintSkyInk: '#1d5f8a',
  tintTeal: '#e0f2f1',
  tintTealInk: '#0f6e66',
  tintStone: '#fde6ea',
  tintStoneInk: '#9c2f55',
} as const;

export type ColorName = keyof typeof colors;

/** The website CSS custom property behind each colour. */
export const cssToken: Record<ColorName, string> = {
  navy: '--color-pastel-navy',
  blue: '--color-pastel-blue',
  sky: '--color-pastel-sky',
  skySoft: '--color-pastel-sky-soft',
  pink: '--color-pastel-pink',
  pinkSoft: '--color-pastel-pink-soft',
  pinkLine: '--color-pastel-pink-line',
  butter: '--color-pastel-butter',
  butterPressed: '--color-pastel-butter-hover',
  butterSoft: '--color-pastel-butter-soft',
  mintSoft: '--color-pastel-mint-soft',
  lilacSoft: '--color-pastel-lilac-soft',
  surface: '--color-surface',
  inkSoft: '--color-ink-soft',
  inkMuted: '--color-ink-muted',
  cobalt: '--color-brand-strong',
  navyPressed: '--color-brand-hover',
  onHeaderMuted: '--color-on-header-muted',
  onDeep: '--color-on-deep',
  onDeepMuted: '--color-on-deep-muted',
  onNavyMuted: '--color-on-brand-muted',
  line: '--color-line',
  lineStrong: '--color-line-strong',
  tintBrandLine: '--color-tint-brand-line',
  banner2: '--color-banner-2',
  banner3: '--color-banner-3',
  chevron: '--color-chevron',
  scrim: '--color-scrim',
  sale: '--color-sale',
  tintRose: '--color-tint-rose',
  tintRoseLine: '--color-tint-rose-line',
  tintGreen: '--color-tint-green',
  tintGreenInk: '--color-tint-green-ink',
  tintGreenLine: '--color-tint-green-line',
  tintBlue: '--color-tint-blue',
  tintBlueInk: '--color-tint-blue-ink',
  tintBlueLine: '--color-tint-blue-line',
  tintAmber: '--color-tint-amber',
  tintAmberInk: '--color-tint-amber-ink',
  tintAmberLine: '--color-tint-amber-line',
  tintViolet: '--color-tint-violet',
  tintVioletInk: '--color-tint-violet-ink',
  tintSky: '--color-tint-sky',
  tintSkyInk: '--color-tint-sky-ink',
  tintTeal: '--color-tint-teal',
  tintTealInk: '--color-tint-teal-ink',
  tintStone: '--color-tint-stone',
  tintStoneInk: '--color-tint-stone-ink',
};

/**
 * A token colour at an opacity (the kit's `color-mix(… N%, transparent)`): the scrim at 50%, the gallery
 * counter's navy at 75%, the zoom hint's white at 90%. Only token colours go in.
 */
export function alpha(color: string, opacity: number): string {
  const hex = color.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

/** Shapes (DESIGN_HANDOFF "Shapes"): pills, inputs, image wells, product cards, cards, panels and sheets. */
export const radius = {
  control: 999,
  input: 14,
  well: 16,
  productCard: 22,
  card: 24,
  panel: 28,
  logoTile: 10,
} as const;

/** The one card shadow (`--shadow-card`: 0 12px 28px -14px navy at 0.28): iOS shadow, Android elevation 4. */
export const shadowCard = {
  shadowColor: colors.navy,
  shadowOpacity: 0.28,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 12 },
  elevation: 4,
} as const;

/** The design's spacing steps (kit.css): screen padding 16, gaps 12, row gap 8. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

/** Touch targets: 44 pt on iOS, 48 dp on Android (NON_FUNCTIONAL § Accessibility). */
export const minTarget = 48;

/** Phones only: on a tablet the content is centred and at most this wide (dp). */
export const maxContentWidth = 600;
