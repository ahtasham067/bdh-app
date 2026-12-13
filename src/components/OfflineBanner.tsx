// The offline banner under the header on every screen (NON_FUNCTIONAL "Network state"; kit.css
// .offline-bar, design 47–49): amber, the wifi-off glyph, an alert announced once per offline spell.
import WifiOff from 'lucide-react-native/icons/wifi-off';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';

import { useOnline } from '@/offline/network';
import { font } from '@/theme/fonts';
import { colors } from '@/theme/tokens';

export const OFFLINE_MESSAGE = 'You are offline, showing saved items';

/** How far the banner runs up under the header's rounded corners (its radius). */
const UNDER_HEADER = 24;

export function OfflineBanner() {
  const online = useOnline();
  const announced = useRef(false);

  useEffect(() => {
    if (online) {
      announced.current = false;
    } else if (!announced.current) {
      announced.current = true;
      AccessibilityInfo.announceForAccessibility(OFFLINE_MESSAGE);
    }
  }, [online]);

  if (online) return null;
  return (
    <View style={styles.bar} accessible accessibilityRole="alert" testID="offline-banner">
      <WifiOff size={18} color={colors.tintAmberInk} strokeWidth={2} />
      <Text style={styles.text}>{OFFLINE_MESSAGE}</Text>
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
