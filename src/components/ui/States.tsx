// The app-wide states (SCREENS_AND_FLOWS "App-wide states"; designs 40–48): an empty state card, a
// load error with Try again, offline with nothing saved, a form's offline line, and the "Saved 2 h ago" badge.
import CloudOff from 'lucide-react-native/icons/cloud-off';
import History from 'lucide-react-native/icons/rotate-ccw-clock';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import WifiOff from 'lucide-react-native/icons/wifi-off';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { useAnnouncement } from '@/a11y/useAnnouncement';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { useOnline } from '@/offline/network';
import { font } from '@/theme/fonts';
import { type } from '@/theme/type';
import { colors, shadowCard } from '@/theme/tokens';

/** A round tinted icon well (screen.css .ring). */
export function Ring({ children, size = 40, background = colors.pinkSoft }: { children: ReactNode; size?: number; background?: string }) {
  return <View style={[styles.ring, { width: size, height: size, backgroundColor: background }]}>{children}</View>;
}

/** The empty-state card: icon, title, optional text, then its buttons (screens-c.js emptyState). */
export function EmptyState({ icon, title, text, children, testID }: { icon: ReactNode; title: string; text?: string; children?: ReactNode; testID?: string }) {
  return (
    <View style={styles.card} testID={testID}>
      <Ring size={72}>{icon}</Ring>
      <Text style={[type.section, styles.center]} accessibilityRole="header">
        {title}
      </Text>
      {text ? <Text style={[type.body, styles.soft, styles.center]}>{text}</Text> : null}
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

/** A failed load: the website's message and Try again (45-load-error). */
export function LoadError({ message, onRetry, style }: { message: string; onRetry: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.error, style]} testID="load-error">
      <Notice tone="error">{message}</Notice>
      <Button label="Try again" tone="navy" size="lg" block onPress={onRetry} icon={<RefreshCw size={18} color={colors.surface} strokeWidth={2} />} />
    </View>
  );
}

export const OFFLINE_NOTHING = "You're offline. Connect to the internet and try again.";
/** A product list whose filters were never loaded on this phone (SCREENS_AND_FLOWS, list "Offline"). */
export const NOT_SAVED = 'This list isn’t saved for offline use.';

/**
 * A form's line while offline, above its send button, which is disabled then (SCREENS_AND_FLOWS "Every
 * form that sends"), drawn as the cart's and checkout's offline line.
 */
export function OfflineFormNote() {
  const online = useOnline();
  useAnnouncement(online ? null : OFFLINE_NOTHING);
  if (online) return null;
  return (
    <View style={styles.offlineNote} testID="offline-form-note">
      <WifiOff size={18} color={colors.navy} strokeWidth={2} />
      <Text style={[type.small, styles.offlineText]}>{OFFLINE_NOTHING}</Text>
    </View>
  );
}

/** Offline with nothing saved for this screen. */
export function OfflineNothing({ onRetry }: { onRetry: () => void }) {
  return (
    <EmptyState icon={<CloudOff size={34} color={colors.navy} strokeWidth={2} />} title={OFFLINE_NOTHING} testID="offline-nothing">
      <Button label="Try again" tone="navy" size="lg" onPress={onRetry} icon={<RefreshCw size={18} color={colors.surface} strokeWidth={2} />} />
    </EmptyState>
  );
}

/** "Saved 2 h ago": how old the saved copy shown offline is (47-offline-home). */
export function savedAgo(updatedAt: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - updatedAt) / 60000));
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

export function SavedBadge({ updatedAt }: { updatedAt: number }) {
  return (
    <View style={styles.cached}>
      <History size={14} color={colors.tintBlueInk} strokeWidth={2} />
      <Text style={styles.cachedText}>Saved {savedAgo(updatedAt)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  offlineNote: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  offlineText: { ...font(800), flex: 1 },
  ring: { borderRadius: 999, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    ...shadowCard,
    gap: 12,
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
    marginTop: 24,
  },
  center: { textAlign: 'center' },
  soft: { color: colors.inkSoft },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 6, alignSelf: 'stretch' },
  error: { gap: 12 },
  cached: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
    backgroundColor: colors.tintBlue,
  },
  cachedText: { ...font(800), fontSize: 12, color: colors.navy },
});
