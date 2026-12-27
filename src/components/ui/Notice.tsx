// Notices (kit.css .notice, the website's Notice): error, success, info, warning, with their icon, an
// optional bold title, and an action (Try again).
// - Text only: one accessible element, an alert for errors; its label is left to the platform, which
//   builds it from the visible title and text. With controls inside (Try again, Undo), it isn't one
//   element: an accessible element hides its controls from VoiceOver.
// - Said to VoiceOver and TalkBack (docs/plans/announcements.md): an error with text only, by default,
//   when it appears or changes on the screen in view; any other notice only with `announce` (true for
//   its own text, or the text to say). `announceKey` says it again when it changes; `announceHold`
//   keeps a notice that goes and comes back the same from being said again.
import CircleAlert from 'lucide-react-native/icons/circle-exclamation-point';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import Info from 'lucide-react-native/icons/info';
import TriangleAlert from 'lucide-react-native/icons/triangle-exclamation-point';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { joinSpoken } from '@/a11y/announce';
import { useAnnouncement } from '@/a11y/useAnnouncement';
import { font } from '@/theme/fonts';
import { colors } from '@/theme/tokens';

export type NoticeTone = 'error' | 'success' | 'info' | 'warning';

const TONES: Record<NoticeTone, { bg: string; line: string; icon: string; Icon: typeof Info }> = {
  error: { bg: colors.tintRose, line: colors.tintRoseLine, icon: colors.sale, Icon: CircleAlert },
  success: { bg: colors.tintGreen, line: colors.tintGreenLine, icon: colors.tintGreenInk, Icon: CircleCheck },
  info: { bg: colors.tintBlue, line: colors.tintBlueLine, icon: colors.tintBlueInk, Icon: Info },
  warning: { bg: colors.tintAmber, line: colors.tintAmberLine, icon: colors.tintAmberInk, Icon: TriangleAlert },
};

export interface NoticeProps {
  tone: NoticeTone;
  title?: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** What is said when it appears: by default its own text for an error with text only, else nothing. */
  announce?: boolean | string;
  announceKey?: unknown;
  announceHold?: boolean;
}

export function Notice({ tone, title, children, style, announce, announceKey, announceHold }: NoticeProps) {
  const look = TONES[tone];
  const textOnly = typeof children === 'string';
  const own = textOnly ? joinSpoken([title ?? '', children]) : null;
  const spoken = typeof announce === 'string' ? announce : (announce ?? (tone === 'error' && textOnly)) ? own : null;
  useAnnouncement(spoken, { key: announceKey, hold: announceHold });
  return (
    <View
      style={[styles.notice, { backgroundColor: look.bg, borderColor: look.line }, style]}
      accessible={textOnly || undefined}
      accessibilityRole={textOnly && tone === 'error' ? 'alert' : undefined}
    >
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
