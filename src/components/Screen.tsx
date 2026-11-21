// A screen: its header, the offline banner under it, then the page (sky) below.
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { OfflineBanner } from '@/components/OfflineBanner';
import { colors } from '@/theme/tokens';

export function Screen({ header, children, testID }: { header: ReactNode; children?: ReactNode; testID?: string }) {
  return (
    <View style={styles.screen} testID={testID}>
      {header}
      <OfflineBanner />
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sky },
  body: { flex: 1 },
});
