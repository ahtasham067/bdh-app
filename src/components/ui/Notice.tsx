// Notices (kit.css .notice, the website's Notice): error, success, info, warning, with their icon, an
// optional bold title, and an action (Try again).
import CircleAlert from 'lucide-react-native/icons/circle-exclamation-point';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import Info from 'lucide-react-native/icons/info';
import TriangleAlert from 'lucide-react-native/icons/triangle-exclamation-point';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { font } from '@/theme/fonts';
import { colors } from '@/theme/tokens';

export type NoticeTone = 'error' | 'success' | 'info' | 'warning';

const TONES: Record<NoticeTone, { bg: string; line: string; icon: string; Icon: typeof Info }> = {
  error: { bg: colors.tintRose, line: colors.tintRoseLine, icon: colors.sale, Icon: CircleAlert },
  success: { bg: colors.tintGreen, line: colors.tintGreenLine, icon: colors.tintGreenInk, Icon: CircleCheck },
  info: { bg: colors.tintBlue, line: colors.tintBlueLine, icon: colors.tintBlueInk, Icon: Info },
  warning: { bg: colors.tintAmber, line: colors.tintAmberLine, icon: colors.tintAmberInk, Icon: TriangleAlert },
};

export function Notice({ tone, title, children, style }: { tone: NoticeTone; title?: string; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const look = TONES[tone];
  return (
    <View style={[styles.notice, { backgroundColor: look.bg, borderColor: look.line }, style]} accessibilityRole={tone === 'error' ? 'alert' : undefined}>
      <look.Icon size={20} color={look.icon} strokeWidth={2} />
      <View style={styles.body}>
        {title ? <Text style={[styles.text, styles.title]}>{title}</Text> : null}
        {typeof children === 'string' ? <Text style={styles.text}>{children}</Text> : children}
      </View>
    </View>
  );
}

export const noticeText = StyleSheet.create({ text: { ...font(600), fontSize: 14, lineHeight: 20, color: colors.navy } }).text;

const styles = StyleSheet.create({
  notice: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1 },
  body: { flex: 1, gap: 2 },
  text: noticeText,
  title: { ...font(900) },
});
