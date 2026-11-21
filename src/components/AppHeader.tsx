// The website's pink header, running under the status bar (screen.css .app-head): rounded bottom
// corners, the card shadow. Home shows the logo lockup; every other tab's root shows its title.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LogoLockup } from '@/components/Logo';
import { type } from '@/theme/type';
import { colors, shadowCard } from '@/theme/tokens';

function HeaderFrame({ children, testID }: { children: ReactNode; testID?: string }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={[styles.frame, { paddingTop: top + 2 }]} testID={testID}>
      {children}
    </View>
  );
}

/** Home: the logo lockup (the wishlist heart and the search arrive with their features). */
export function HomeHeader() {
  return (
    <HeaderFrame testID="header-home">
      <View style={styles.inner}>
        <LogoLockup />
      </View>
    </HeaderFrame>
  );
}

/** A tab's root: its title (app.js innerHeader with `back: false`). */
export function ScreenHeader({ title }: { title: string }) {
  return (
    <HeaderFrame testID="header-title">
      <View style={styles.titleRow}>
        <Text style={type.screenTitle} accessibilityRole="header" numberOfLines={2}>
          {title}
        </Text>
      </View>
    </HeaderFrame>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: colors.pink,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    zIndex: 5,
    ...shadowCard,
  },
  inner: { paddingHorizontal: 16, paddingBottom: 14, gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 16, paddingBottom: 14 },
});
