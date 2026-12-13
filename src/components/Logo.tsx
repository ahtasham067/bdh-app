// The two logos (DESIGN_HANDOFF "Logo"): the header's butter tile with "BDH" (with the wordmark and
// tagline beside it), and the navy tile with the white BDH strokes (app icon and splash), drawn from
// the website's own lib/logo-mark.ts.
import { StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { BRAND } from '@/shared/brand';
import { markTile } from '@/shared/logo-mark';
import { font } from '@/theme/fonts';
import { colors, radius } from '@/theme/tokens';

/** The navy tile with the white strokes, rounded (radius 14 of 64). */
export function LogoMark({ size }: { size: number }) {
  return <SvgXml xml={markTile(size)} width={size} height={size} accessibilityLabel={BRAND.name} accessibilityRole="image" />;
}

/** The header lockup: butter tile, the shop's name and the tagline (kit.css .logo-tile, .wordmark, .tagline). */
export function LogoLockup() {
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel={`${BRAND.name}, ${BRAND.tagline}`}>
      <View style={styles.tile}>
        {/* The logo's letters keep their size at any text size; the name beside them scales. */}
        <Text style={styles.tileText} allowFontScaling={false}>
          {BRAND.mark}
        </Text>
      </View>
      <View style={styles.names}>
        <Text style={styles.wordmark} numberOfLines={1}>
          {BRAND.name}
        </Text>
        <Text style={styles.tagline} numberOfLines={1}>
          {BRAND.tagline}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  tile: {
    height: 40,
    minWidth: 40,
    paddingHorizontal: 6,
    borderRadius: radius.logoTile,
    backgroundColor: colors.butter,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileText: { ...font(900), fontSize: 16, letterSpacing: 0.32, color: colors.navy },
  names: { flexShrink: 1 },
  wordmark: { ...font(900), fontSize: 17, lineHeight: 20, color: colors.navy },
  tagline: { ...font(700), fontSize: 12, lineHeight: 15, color: colors.onHeaderMuted },
});
