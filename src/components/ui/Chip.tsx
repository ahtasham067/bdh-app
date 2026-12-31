// Chips (kit.css .chip): 44 high pills. Plain (white, ink-muted rim), on (navy), brand (the brand
// strip: borderless, an optional 28 pt logo), more ("+N more", cobalt) and an active filter
// ("Category: Pens ✕", navy).
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { CloseIcon } from '@/components/ink/icons';
import { targetSlop } from '@/components/ui/target';
import { font } from '@/theme/fonts';
import { colors, radius, space } from '@/theme/tokens';

export interface ChipProps {
  label: string;
  onPress?: () => void;
  selected?: boolean;
  /** A count after the label ("Dollar 12"). */
  count?: number;
  variant?: 'plain' | 'brand' | 'more';
  /** A brand's logo (or initial) before the label. */
  leading?: ReactNode;
  accessibilityLabel?: string;
  /** `link` when the chip opens another screen (a brand's category); a filter is a `button`. */
  role?: 'button' | 'link';
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function Chip({ label, onPress, selected = false, count, variant = 'plain', leading, accessibilityLabel, role = 'button', style, testID }: ChipProps) {
  const on = selected && variant === 'plain';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel ?? (count !== undefined ? `${label}, ${count}` : label)}
      accessibilityState={{ selected }}
      testID={testID}
      hitSlop={targetSlop(CHIP_HEIGHT)}
      style={({ pressed }) => [
        styles.chip,
        variant !== 'plain' && styles.borderless,
        variant === 'brand' && leading ? styles.withLogo : null,
        on && styles.on,
        pressed && !on && styles.pressed,
        style,
      ]}
    >
      {leading}
      <Text style={[styles.label, variant === 'brand' && styles.brandLabel, variant === 'more' && styles.moreLabel, on && styles.onLabel]}>{label}</Text>
      {count !== undefined && <Text style={[styles.count, on && styles.onLabel]}>{count}</Text>}
    </Pressable>
  );
}

/** "Category: Pens ✕": a filter that is on; pressing it removes it. */
export function ActiveFilterChip({ name, value, onRemove }: { name: string; value: string; onRemove: () => void }) {
  return (
    <Pressable
      onPress={onRemove}
      accessibilityRole="button"
      accessibilityLabel={`Remove filter ${name}: ${value}`}
      hitSlop={targetSlop(CHIP_HEIGHT)}
      style={({ pressed }) => [styles.chip, styles.on, styles.active, pressed && styles.activePressed]}
    >
      <Text style={styles.activeValue}>
        <Text style={styles.activeKey}>{name}: </Text>
        {value}
      </Text>
      <CloseIcon size={18} color={colors.surface} strokeWidth={2} />
    </Pressable>
  );
}

/** A brand's logo circle (28 pt), or its initial on butter soft. */
export function BrandLogo({ children }: { children: ReactNode }) {
  return <View style={styles.logo}>{children}</View>;
}

export const chipStyles = StyleSheet.create({
  initial: { ...font(900), fontSize: 12, color: colors.navy },
});

/** The website's 44 px chips; a hitSlop takes taps on the rest of the 48 × 48 target. */
const CHIP_HEIGHT = 44;

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: CHIP_HEIGHT,
    // A name wider than the screen (large text) takes a second line inside the chip.
    maxWidth: '100%',
    paddingHorizontal: 16,
    paddingVertical: space.sm,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.inkMuted,
    alignSelf: 'flex-start',
  },
  borderless: { borderColor: 'transparent' },
  withLogo: { paddingLeft: 8 },
  on: { backgroundColor: colors.navy, borderColor: colors.navy },
  pressed: { backgroundColor: colors.skySoft },
  label: { ...font(700), fontSize: 14, color: colors.inkSoft, flexShrink: 1 },
  brandLabel: { ...font(800), color: colors.navy },
  moreLabel: { ...font(900), color: colors.cobalt },
  onLabel: { color: colors.surface },
  count: { ...font(600), fontSize: 14, color: colors.inkSoft, opacity: 0.8 },
  active: { paddingRight: 12, gap: 6 },
  activePressed: { backgroundColor: colors.navyPressed },
  activeKey: { ...font(600), fontSize: 14, color: colors.surface, opacity: 0.8 },
  activeValue: { ...font(800), fontSize: 14, color: colors.surface, flexShrink: 1 },
  logo: { width: 28, height: 28, borderRadius: 999, backgroundColor: colors.butterSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
