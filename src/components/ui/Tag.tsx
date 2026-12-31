// Small labels (kit.css .tag, .pill): a tag (butter or navy, e.g. "-33%", "Out of stock", "2 in cart")
// and a status pill with a dot (amber, violet, blue, green, rose).
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { font } from '@/theme/fonts';
import { colors } from '@/theme/tokens';

export function Tag({ label, tone = 'butter', style }: { label: string; tone?: 'butter' | 'navy'; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.tag, tone === 'navy' && styles.navy, style]}>
      <Text style={[styles.tagText, tone === 'navy' && styles.navyText]}>{label}</Text>
    </View>
  );
}

/** neutral: a status the app doesn't know (shown as it is, no colour of its own). */
export type PillTone = 'amber' | 'violet' | 'blue' | 'green' | 'rose' | 'neutral';

const PILL: Record<PillTone, { bg: string; dot: string }> = {
  amber: { bg: colors.tintAmber, dot: colors.tintAmberInk },
  violet: { bg: colors.tintViolet, dot: colors.tintVioletInk },
  blue: { bg: colors.tintBlue, dot: colors.tintBlueInk },
  green: { bg: colors.tintGreen, dot: colors.tintGreenInk },
  rose: { bg: colors.tintRose, dot: colors.sale },
  neutral: { bg: colors.skySoft, dot: colors.inkMuted },
};

/** A status pill. `name` is what a screen reader says for it ("Order status: Pending"); its label otherwise. */
export function Pill({ label, tone, name, style }: { label: string; tone: PillTone; name?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.pill, { backgroundColor: PILL[tone].bg }, style]} accessible accessibilityLabel={name ?? label}>
      <View style={[styles.dot, { backgroundColor: PILL[tone].dot }]} />
      <Text style={styles.pillText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { alignSelf: 'flex-start', borderRadius: 999, paddingVertical: 3, paddingHorizontal: 10, backgroundColor: colors.butter },
  navy: { backgroundColor: colors.navy },
  tagText: { ...font(800), fontSize: 12, lineHeight: 16, color: colors.navy, textAlign: 'center' },
  navyText: { color: colors.surface },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 11,
  },
  dot: { width: 7, height: 7, borderRadius: 999 },
  pillText: { ...font(700), fontSize: 13, lineHeight: 16, color: colors.navy, flexShrink: 1 },
});
