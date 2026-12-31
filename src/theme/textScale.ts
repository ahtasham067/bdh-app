// What follows the phone's text size (Settings, "Font size") besides the text itself: how many columns
// fit, how many lines a name may take, and the circles drawn around a letter or a number.
import { useWindowDimensions } from 'react-native';

import { maxContentWidth } from './tokens';

/** Above this, names are shown whole however many lines they take. */
const LARGE_TEXT = 1.3;
/** The narrowest a column may be, in dp at the default text size, for its longest words. */
const COLUMN = 130;

export interface TextScale {
  /** How much larger than usual text is drawn; never under 1, so nothing drawn around it shrinks. */
  scale: number;
  /** Two side by side, or one under the other where two would cut words (a narrow phone, large text). */
  columns: 1 | 2;
  /** `numberOfLines` of a product's or a category's name. */
  nameLines: 2 | undefined;
}

export function useTextScale(): TextScale {
  const { width, fontScale } = useWindowDimensions();
  const scale = Math.max(1, fontScale);
  const column = Math.min(width, maxContentWidth) / 2 / scale;
  return { scale, columns: column >= COLUMN ? 2 : 1, nameLines: scale > LARGE_TEXT ? undefined : 2 };
}

/**
 * How far words with a fixed place may grow (`maxFontSizeMultiplier`): until the `widest` of them, in dp
 * at the default size, fills its `room`, and never more than `most`.
 */
export function fitScale(room: number, widest: number, most: number): number {
  return Math.min(most, Math.max(1, room / widest));
}
