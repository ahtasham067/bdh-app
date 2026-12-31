// Buttons (kit.css .btn, the website's inkButton): pill shapes. Solid = butter (calls to action),
// navy, outline (white with an ink-muted rim, the app's 3:1 border), control (filter-like), text
// (an underlined cobalt link) and danger (sale red with white words: Delete account, design 32). Sizes: sm 44, md 46, lg 50, xl 52 high; block fills the width.
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { targetSlop } from '@/components/ui/target';
import { font } from '@/theme/fonts';
import { colors, space } from '@/theme/tokens';

export type ButtonTone = 'solid' | 'navy' | 'outline' | 'control' | 'text' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl';

const HEIGHT: Record<ButtonSize, number> = { sm: 44, md: 46, lg: 50, xl: 52 };
const PADDING: Record<ButtonSize, number> = { sm: 16, md: 20, lg: 24, xl: 28 };
const FONT: Record<ButtonSize, number> = { sm: 14, md: 15, lg: 15, xl: 16 };

const TONE: Record<ButtonTone, { bg: string; pressed: string; fg: string; border?: { width: number; color: string } }> = {
  solid: { bg: colors.butter, pressed: colors.butterPressed, fg: colors.navy },
  navy: { bg: colors.navy, pressed: colors.navyPressed, fg: colors.surface },
  outline: { bg: colors.surface, pressed: colors.skySoft, fg: colors.navy, border: { width: 2, color: colors.inkMuted } },
  control: { bg: colors.surface, pressed: colors.skySoft, fg: colors.inkSoft, border: { width: 1.5, color: colors.inkMuted } },
  text: { bg: 'transparent', pressed: 'transparent', fg: colors.cobalt },
  // No pressed red among the website's colours: pressed, it fades a little instead.
  danger: { bg: colors.sale, pressed: colors.sale, fg: colors.surface },
};

export function buttonTextColor(tone: ButtonTone): string {
  return TONE[tone].fg;
}

export interface ButtonProps {
  label: string;
  onPress?: () => void;
  tone?: ButtonTone;
  size?: ButtonSize;
  block?: boolean;
  disabled?: boolean;
  /** Shows a spinner in place of the icon and blocks presses. */
  busy?: boolean;
  icon?: ReactNode;
  /** An icon after the label ("Shop products →"). */
  iconAfter?: ReactNode;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Button({
  label,
  onPress,
  tone = 'solid',
  size = 'md',
  block = false,
  disabled = false,
  busy = false,
  icon,
  iconAfter,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: ButtonProps) {
  const look = TONE[tone];
  const inactive = disabled || busy;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy }}
      testID={testID}
      hitSlop={targetSlop(HEIGHT[size])}
      style={({ pressed }) => [
        styles.base,
        { minHeight: HEIGHT[size], paddingHorizontal: tone === 'text' ? 8 : PADDING[size], backgroundColor: pressed && !inactive ? look.pressed : look.bg },
        look.border && { borderWidth: look.border.width, borderColor: look.border.color },
        block && styles.block,
        pressed && !inactive && tone === 'danger' && styles.fade,
        disabled && styles.disabled,
        style,
      ]}
    >
      {busy ? <ActivityIndicator color={look.fg} /> : icon ? <View>{icon}</View> : null}
      <Text style={[styles.label, { fontSize: FONT[size], color: look.fg }, tone === 'control' && font(700), tone === 'text' && styles.underline]}>
        {label}
      </Text>
      {iconAfter ? <View>{iconAfter}</View> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 999,
    alignSelf: 'flex-start',
    paddingVertical: space.sm,
  },
  block: { alignSelf: 'stretch' },
  disabled: { opacity: 0.5 },
  fade: { opacity: 0.85 },
  label: { ...font(800), textAlign: 'center', flexShrink: 1 },
  underline: { textDecorationLine: 'underline' },
});
