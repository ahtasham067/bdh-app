// Touch targets (NON_FUNCTIONAL "Accessibility"): at least 44 × 44 pt on iOS and 48 × 48 dp on Android.
// The same code draws both, so every control takes taps on at least 48 × 48: its own size, plus a
// hitSlop where it is drawn smaller (the extra area answers taps without changing the look).
import type { Insets } from 'react-native';

export const MIN_TARGET = 48;

/** The hitSlop that brings a control drawn `height` × `width` up to the 48 × 48 target. */
export function targetSlop(height: number, width: number = height): Insets {
  const vertical = Math.max(0, Math.ceil((MIN_TARGET - height) / 2));
  const horizontal = Math.max(0, Math.ceil((MIN_TARGET - width) / 2));
  return { top: vertical, bottom: vertical, left: horizontal, right: horizontal };
}
