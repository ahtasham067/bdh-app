// A screen: its header, the offline banner under it, then the page (sky) below; all in the screen's
// scope for announcements (src/a11y/ScreenScope.tsx).
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScreenScope } from '@/a11y/ScreenScope';
import { OfflineBanner } from '@/components/OfflineBanner';
import { colors } from '@/theme/tokens';

export function Screen({ header, children, testID }: { header: ReactNode; children?: ReactNode; testID?: string }) {
  return (
    <ScreenScope>
      <View style={styles.screen} testID={testID}>
        {header}
        <OfflineBanner />
        <View style={styles.body}>{children}</View>
      </View>
    </ScreenScope>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sky },
  body: { flex: 1 },
});
