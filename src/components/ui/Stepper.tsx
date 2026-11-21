// The quantity stepper (app.js stepper(); the website's QuantityStepper): − value + in a navy rim,
// 46 high, 44 pt buttons; each end disabled at its limit.
import { Minus, Plus } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/ui/IconButton';
import { font } from '@/theme/fonts';
import { colors } from '@/theme/tokens';

export interface StepperProps {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** What is counted, for the screen reader ("packs", "pieces"). */
  unit?: string;
  disabled?: boolean;
}

export function Stepper({ value, min, max, onChange, unit, disabled = false }: StepperProps) {
  return (
    <View style={styles.box} accessible={false}>
      <IconButton label="One less" background="transparent" disabled={disabled || value <= min} onPress={() => onChange(Math.max(min, value - 1))}>
        <Minus size={18} color={colors.navy} strokeWidth={2} />
      </IconButton>
      <Text style={styles.value} accessibilityLabel={`Quantity ${value}${unit ? ` ${unit}` : ''}`} accessibilityLiveRegion="polite">
        {value}
      </Text>
      <IconButton label="One more" background="transparent" disabled={disabled || value >= max} onPress={() => onChange(Math.min(max, value + 1))}>
        <Plus size={18} color={colors.navy} strokeWidth={2} />
      </IconButton>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 46,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.navy,
    backgroundColor: colors.surface,
    flexShrink: 0,
  },
  value: { ...font(700), fontSize: 15, width: 34, textAlign: 'center', color: colors.navy },
});
