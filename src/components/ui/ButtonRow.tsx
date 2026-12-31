// Buttons side by side, sharing the width; a button that has no room for its words goes on a line of
// its own, full width (a narrow phone, a long label, a large text size).
import { Children, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '@/theme/tokens';

export function ButtonRow({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{Children.map(children, (child) => (child ? <View style={styles.item}>{child}</View> : null))}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  item: { flexGrow: 1, flexShrink: 1 },
});
