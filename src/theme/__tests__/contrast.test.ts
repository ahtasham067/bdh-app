// Contrast (NON_FUNCTIONAL "Accessibility", WCAG 2.2 AA): the colour pairs the app draws, from the
// website's tokens. Text needs 4.5:1 (1.4.3); icons, dots and control borders need 3:1 (1.4.11).
// Text on a tint is always navy; a tint's own ink colours only its icon or dot.
import { colors, type ColorName } from '../tokens';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: ColorName, b: ColorName): number {
  const [light, dark] = [luminance(colors[a]), luminance(colors[b])].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const PAGES: ColorName[] = ['surface', 'sky', 'skySoft'];

/** Text colour → the backgrounds it is drawn on. */
const TEXT: [ColorName, ColorName[]][] = [
  [
    'navy',
    [
      ...PAGES,
      'butter',
      'butterSoft',
      'butterPressed',
      'pink',
      'pinkSoft',
      'mintSoft',
      'lilacSoft',
      'tintRose',
      'tintGreen',
      'tintBlue',
      'tintAmber',
      'tintViolet',
      'tintSky',
      'tintTeal',
      'tintStone',
    ],
  ],
  ['inkSoft', [...PAGES, 'butter', 'butterSoft']],
  ['inkMuted', [...PAGES, 'butterSoft', 'pinkSoft']],
  ['cobalt', [...PAGES, 'butter', 'butterSoft']],
  ['sale', [...PAGES, 'tintRose', 'pinkSoft']],
  ['onHeaderMuted', ['sky', 'surface']],
  ['surface', ['navy', 'navyPressed', 'cobalt', 'sale']],
  ['onDeep', ['navy']],
  ['onDeepMuted', ['navy']],
  ['onNavyMuted', ['navy']],
];

/** Icons, status dots and control borders → their backgrounds. */
const GRAPHICS: [ColorName, ColorName][] = [
  ['tintGreenInk', 'tintGreen'],
  ['tintBlueInk', 'tintBlue'],
  ['tintAmberInk', 'tintAmber'],
  ['tintVioletInk', 'tintViolet'],
  ['tintSkyInk', 'tintSky'],
  ['tintTealInk', 'tintTeal'],
  ['tintStoneInk', 'tintStone'],
  ['sale', 'tintRose'],
  ['inkMuted', 'surface'],
  ['inkMuted', 'skySoft'],
  ['navy', 'surface'],
];

test.each(TEXT.flatMap(([ink, backgrounds]) => backgrounds.map((bg) => [ink, bg] as const)))('text %s on %s is at least 4.5:1', (ink, bg) => {
  expect(contrast(ink, bg)).toBeGreaterThanOrEqual(4.5);
});

test.each(GRAPHICS)('icon or border %s on %s is at least 3:1', (ink, bg) => {
  expect(contrast(ink, bg)).toBeGreaterThanOrEqual(3);
});

test('the formula: navy on white is 12.67:1, as the website measured', () => {
  expect(contrast('navy', 'surface')).toBeCloseTo(12.67, 2);
});
