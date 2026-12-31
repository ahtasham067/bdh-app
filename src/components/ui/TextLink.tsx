// An underlined link on a line of its own (Open in Google Maps, Forgot password?): as wide as its words
// and 44 high like the website's touch rows, with a hitSlop up to the 48 × 48 target. A link inside a
// sentence stays a `Text` in that sentence.
import { Pressable, StyleSheet, Text } from 'react-native';

import { targetSlop } from '@/components/ui/target';
import { font } from '@/theme/fonts';
import { colors } from '@/theme/tokens';

interface TextLinkProps {
  label: string;
  onPress: () => void;
  /** When the words alone don't say where it goes ("Open in Google Maps: Urdu Bazar"). */
  accessibilityLabel?: string;
  /** sm in a card's small print, md beside body text and in the forms. */
  size?: 'sm' | 'md';
  /** On the footer's blue. */
  onDeep?: boolean;
}

export function TextLink({ label, onPress, accessibilityLabel = label, size = 'sm', onDeep = false }: TextLinkProps) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={accessibilityLabel} hitSlop={targetSlop(LINK_HEIGHT)} style={styles.link}>
      <Text style={[styles.text, size === 'md' && styles.md, onDeep && styles.onDeep]}>{label}</Text>
    </Pressable>
  );
}

const LINK_HEIGHT = 44;

const styles = StyleSheet.create({
  link: { minHeight: LINK_HEIGHT, justifyContent: 'center', alignSelf: 'flex-start' },
  text: { ...font(800), fontSize: 14, lineHeight: 20, color: colors.cobalt, textDecorationLine: 'underline' },
  md: { fontSize: 15, lineHeight: 22 },
  onDeep: { color: colors.onDeep },
});
