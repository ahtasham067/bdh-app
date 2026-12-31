// The Account tab's lists (screen.css .list/.li, screens-b.js menuRow): white cards of 56 dp rows, each
// with its icon in a pink ring, the label, and on the right a chevron, an "opens outside" mark, a count,
// or nothing (Log out). A small grey label names each group.
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import ExternalLink from 'lucide-react-native/icons/external-link';
import { Children, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CountBadge } from '@/components/AppHeader';
import { Ring } from '@/components/ui/States';
import { font } from '@/theme/fonts';
import { useTextScale } from '@/theme/textScale';
import { colors } from '@/theme/tokens';

export type MenuRight = 'chevron' | 'external' | 'none' | number;

export function MenuRow({
  icon,
  label,
  right = 'chevron',
  onPress,
  testID,
}: {
  icon: ReactNode;
  label: string;
  right?: MenuRight;
  onPress: () => void;
  testID?: string;
}) {
  const outside = right === 'external';
  const { columns } = useTextScale();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={outside ? 'link' : 'button'}
      accessibilityLabel={typeof right === 'number' && right > 0 ? `${label}, ${right}` : label}
      accessibilityHint={outside ? 'Opens outside the app' : undefined}
      testID={testID}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {/* In large text on a narrow phone the drawing gives its room to the words. */}
      {columns === 1 ? null : <Ring>{icon}</Ring>}
      <Text style={styles.label}>{label}</Text>
      <View style={styles.right}>
        {right === 'chevron' ? <ChevronRight size={20} color={colors.inkMuted} strokeWidth={2} /> : null}
        {outside ? <ExternalLink size={18} color={colors.inkMuted} strokeWidth={2} /> : null}
        {typeof right === 'number' && right > 0 ? <CountBadge count={right} /> : null}
      </View>
    </Pressable>
  );
}

/** A white card of rows, a hairline between them. */
export function MenuList({ children }: { children: ReactNode }) {
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.list}>
      {rows.map((row, index) => (
        <View key={index} style={index < rows.length - 1 ? styles.divided : undefined}>
          {row}
        </View>
      ))}
    </View>
  );
}

/** A group's name ("Account", "Shop", "Help"). */
export function MenuLabel({ children }: { children: string }) {
  return (
    <Text style={styles.groupLabel} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** The icon inside a row's ring: 20, navy. */
export const ICON = { size: 20, color: colors.navy, strokeWidth: 2 } as const;

const styles = StyleSheet.create({
  list: { backgroundColor: colors.surface, borderRadius: 24, overflow: 'hidden' },
  divided: { borderBottomWidth: 1, borderBottomColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 12, paddingHorizontal: 16 },
  pressed: { backgroundColor: colors.skySoft },
  label: { ...font(700), fontSize: 16, lineHeight: 22, color: colors.navy, flexShrink: 1 },
  right: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center' },
  groupLabel: { ...font(800), fontSize: 13, lineHeight: 18, color: colors.inkMuted, marginTop: 4 },
});
