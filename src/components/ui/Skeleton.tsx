// Loading placeholders in sky soft, of the final size (SCREENS_AND_FLOWS "App-wide states"; 44-loading).
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { colors, shadowCard } from '@/theme/tokens';

export function Skeleton({ width, height, radius = 10, style }: { width?: DimensionValue; height: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ width, height, borderRadius: radius, backgroundColor: colors.skySoft }, style]} />;
}

/** A product card while loading (screens-c.js skelCard). */
export function SkeletonCard({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.card, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.well} />
      <View style={styles.body}>
        <Skeleton width={60} height={10} />
        <Skeleton width={120} height={14} />
        <Skeleton width={70} height={18} />
        <Skeleton width="100%" height={44} radius={999} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: 22, overflow: 'hidden', ...shadowCard },
  well: { marginTop: 8, marginHorizontal: 8, aspectRatio: 5 / 4, borderRadius: 16, backgroundColor: colors.skySoft },
  body: { padding: 10, gap: 8 },
});
