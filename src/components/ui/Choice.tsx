// Choices (screen.css .option/.radio/.check): an option card (a title and a line under it, the radio on
// the right; chosen: navy rim on butter; off: faded), a radio row (the payment method), and a checkbox
// ("Save this address to my account"). Each is one target of at least 48 pt.
import Check from 'lucide-react-native/icons/check';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '@/theme/tokens';
import { type } from '@/theme/type';

export function RadioDot({ on }: { on: boolean }) {
  return <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.dot} /> : null}</View>;
}

export function RadioCard({
  title,
  sub,
  selected,
  disabled = false,
  onPress,
  accessibilityLabel,
  right,
  style,
  testID,
}: {
  title: string;
  sub?: string | null;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  /** Beside the radio (a saved address's Remove). */
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <View style={[styles.option, selected && styles.optionOn, disabled && styles.optionOff, style]}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected, disabled }}
        accessibilityLabel={accessibilityLabel ?? [title, sub].filter(Boolean).join(', ')}
        testID={testID}
        style={styles.press}
      >
        <View style={styles.row}>
          <Text style={[type.label, styles.grow]}>{title}</Text>
          <RadioDot on={selected} />
        </View>
        {sub ? <Text style={[type.small, styles.muted]}>{sub}</Text> : null}
      </Pressable>
      {right}
    </View>
  );
}

export function RadioRow({
  label,
  hint,
  selected,
  onPress,
  testID,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={[label, hint].filter(Boolean).join(', ')}
      testID={testID}
      style={styles.radioRow}
    >
      <View style={styles.radioTop}>
        <RadioDot on={selected} />
      </View>
      <View style={styles.grow}>
        <Text style={type.label}>{label}</Text>
        {hint ? <Text style={[type.small, styles.muted]}>{hint}</Text> : null}
      </View>
    </Pressable>
  );
}

export function Checkbox({ label, checked, onChange, testID }: { label: string; checked: boolean; onChange: (checked: boolean) => void; testID?: string }) {
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      testID={testID}
      style={styles.checkRow}
    >
      <View style={[styles.check, checked && styles.checkOn]}>{checked ? <Check size={16} color={colors.surface} strokeWidth={3} /> : null}</View>
      <Text style={[type.body, styles.grow]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.inkMuted,
    backgroundColor: colors.surface,
    minHeight: 60,
  },
  optionOn: { borderWidth: 2, borderColor: colors.navy, backgroundColor: colors.butterSoft },
  optionOff: { opacity: 0.5 },
  press: { flex: 1, gap: 2, paddingVertical: 12, paddingHorizontal: 14, minHeight: 56 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  grow: { flex: 1 },
  muted: { color: colors.inkMuted },
  radio: { width: 22, height: 22, borderRadius: 999, borderWidth: 2, borderColor: colors.inkMuted, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.navy },
  dot: { width: 11, height: 11, borderRadius: 999, backgroundColor: colors.navy },
  radioRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', minHeight: 48 },
  radioTop: { marginTop: 2 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.inkMuted, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.navy, borderColor: colors.navy },
});
