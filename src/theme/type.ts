// The type scale (docs/spec/design/src/kit.css "Type"), in pt / dp.
import type { TextStyle } from 'react-native';

import { font } from './fonts';
import { colors } from './tokens';

const base: TextStyle = { color: colors.navy };

export const type = {
  hero: { ...base, ...font(900), fontSize: 28, lineHeight: 32, letterSpacing: -0.28 },
  title: { ...base, ...font(900), fontSize: 26, lineHeight: 30 },
  section: { ...base, ...font(900), fontSize: 22, lineHeight: 28 },
  /** An inner screen's header title (app.js innerHeader). */
  screenTitle: { ...base, ...font(900), fontSize: 20, lineHeight: 24 },
  cardTitle: { ...base, ...font(800), fontSize: 18, lineHeight: 24 },
  name: { ...base, ...font(800), fontSize: 15, lineHeight: 20 },
  body: { ...base, ...font(500), fontSize: 15, lineHeight: 22 },
  label: { ...base, ...font(700), fontSize: 15, lineHeight: 20 },
  small: { ...base, ...font(600), fontSize: 13, lineHeight: 18 },
  micro: { ...base, ...font(800), fontSize: 12, lineHeight: 16 },
  caps: { ...base, ...font(800), fontSize: 12, lineHeight: 16, letterSpacing: 0.72, textTransform: 'uppercase' },
  price: { ...base, ...font(900), fontSize: 18, lineHeight: 22 },
  priceLarge: { ...base, ...font(900), fontSize: 32, lineHeight: 36 },
  total: { ...base, ...font(900), fontSize: 22, lineHeight: 28 },
} satisfies Record<string, TextStyle>;

/**
 * The most a screen's title and its hero heading grow (`maxFontSizeMultiplier`): at 180% their longest
 * words ("Notifications", "completed") still fit a 320 dp phone, where a word cut in two reads worse than
 * a slightly smaller one. They are then still larger than any other text.
 */
export const HEADING_SCALE = 1.8;
