// A round 44 pt icon button (kit.css .icon-btn), with a required accessible label.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { targetSlop } from '@/components/ui/target';
import { colors } from '@/theme/tokens';

export interface IconButtonProps {
  label: string;
  onPress?: () => void;
  children: ReactNode;
  background?: string;
  disabled?: boolean;
  size?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
  accessibilityState?: { selected?: boolean; expanded?: boolean };
  testID?: string;
}

export function IconButton({
  label,
  onPress,
  children,
  background = colors.surface,
  disabled,
  size = 44,
  style,
  accessibilityHint,
  accessibilityState,
  testID,
}: IconButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled, ...accessibilityState }}
      hitSlop={targetSlop(size)}
      testID={testID}
      style={({ pressed }) => [
        styles.base,
        { width: size, height: size, backgroundColor: pressed ? colors.skySoft : background },
        disabled && styles.disabled,
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
});
