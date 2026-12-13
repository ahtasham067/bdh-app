// The connection banner under the header on every screen (NON_FUNCTIONAL "Network state"; kit.css
// .offline-bar, design 47–49): amber, with the wifi-off glyph while the phone is offline, or the
// cloud-off glyph while it is online but the shop doesn't answer (src/offline/reachability.ts). The
// first banner to show a notice announces it, once for all the screens that show it.
import CloudOff from 'lucide-react-native/icons/cloud-off';
import WifiOff from 'lucide-react-native/icons/wifi-off';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { announceNotice, forgetAnnouncement, NOTICE_MESSAGES, useConnectionNotice } from '@/offline/reachability';
import { font } from '@/theme/fonts';
import { colors } from '@/theme/tokens';

export { OFFLINE_MESSAGE, UNREACHABLE_MESSAGE } from '@/offline/reachability';

/** How far the banner runs up under the header's rounded corners (its radius). */
const UNDER_HEADER = 24;

export function OfflineBanner() {
  const notice = useConnectionNotice();

  useEffect(() => {
    if (notice) announceNotice(notice);
    else forgetAnnouncement();
  }, [notice]);

  if (!notice) return null;
  const Icon = notice === 'offline' ? WifiOff : CloudOff;
  return (
    <View style={styles.bar} accessible accessibilityRole="alert" testID={notice === 'offline' ? 'offline-banner' : 'unreachable-banner'}>
      <Icon size={18} color={colors.tintAmberInk} strokeWidth={2} />
      <Text style={styles.text}>{NOTICE_MESSAGES[notice]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: -UNDER_HEADER,
    paddingTop: 8 + UNDER_HEADER,
    paddingBottom: 8,
    paddingHorizontal: 16,
    backgroundColor: colors.tintAmber,
    borderBottomWidth: 1,
    borderBottomColor: colors.tintAmberLine,
  },
  text: { ...font(800), fontSize: 13, lineHeight: 18, color: colors.navy, flexShrink: 1 },
});
