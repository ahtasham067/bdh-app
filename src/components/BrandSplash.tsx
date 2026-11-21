// The splash (design 01-splash; lib/pwa.ts "splash on sky"): the navy BDH tile in the centre of the
// sky page, the shop's name and tagline under it. The native splash shows the same tile in the same
// place, so the hand-over only adds the words. Shown while the fonts and the saved session load.
import { StyleSheet, Text, View } from 'react-native';

import { LogoMark } from '@/components/Logo';
import { BRAND } from '@/shared/brand';
import { font } from '@/theme/fonts';
import { colors } from '@/theme/tokens';

/** The tile's size in dp; app.config.ts gives the native splash image the same width. */
export const SPLASH_TILE = 112;

export function BrandSplash({ onLayout }: { onLayout?: () => void }) {
  return (
    <View style={styles.page} onLayout={onLayout} testID="brand-splash">
      <LogoMark size={SPLASH_TILE} />
      <View style={styles.words}>
        <Text style={styles.name}>{BRAND.name}</Text>
        <Text style={styles.tagline}>{BRAND.tagline}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.sky, alignItems: 'center', justifyContent: 'center' },
  // Below the centred tile without moving it.
  words: { position: 'absolute', top: '50%', marginTop: SPLASH_TILE / 2 + 22, alignItems: 'center' },
  name: { ...font(900), fontSize: 20, lineHeight: 24, color: colors.navy },
  tagline: { ...font(700), fontSize: 13, lineHeight: 18, color: colors.onHeaderMuted },
});
