// The quantity stepper (app.js stepper(); the website's QuantityStepper): − value + in a navy rim,
// 46 high, 44 pt buttons; each end disabled at its limit. With `input` (the cart's lines, as the
// website's number field "Quantity of …"), the value can be typed: digits only, kept as a draft by the
// caller and applied when editing ends. The new value is said to VoiceOver and TalkBack after the
// stepper's own − or + ("Quantity 3 pieces"), not when it changes for another reason (a reset after Add
// to cart; src/a11y/useAnnouncement.ts, usePressedChange). A typed value is said by the caller, which
// applies it: editing may end without the field's end-of-editing event (Android's back).
import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { usePressedChange } from '@/a11y/useAnnouncement';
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
  /** "One pack less" / "One pack more" for packs (the website's QuantityStepper labels). */
  lessLabel?: string;
  moreLabel?: string;
  /** Instead of stopping at `max`: + stays on and this says why it can't go further (the picker). */
  onIncrease?: () => void;
  /** The value as a field to type in (the cart): its label, the draft shown, and when editing ends. */
  input?: StepperInput;
}

export interface StepperInput {
  label: string;
  /** What the field shows: the draft being typed, or the value. */
  text: string;
  /** Digits only reach this. */
  onChangeText: (text: string) => void;
  /** Editing ended: apply the draft (and say the value it gives). */
  onCommit: () => void;
}

/** What the stepper's value says ("Quantity 3 pieces"), here and where a typed value is applied. */
export const quantitySpoken = (value: number, unit?: string) => `Quantity ${value}${unit ? ` ${unit}` : ''}`;

export function Stepper({
  value,
  min,
  max,
  onChange,
  unit,
  disabled = false,
  lessLabel = 'One less',
  moreLabel = 'One more',
  onIncrease,
  input,
}: StepperProps) {
  const spoken = quantitySpoken(value, unit);
  const pressed = usePressedChange(spoken);
  return (
    <View style={styles.box} accessible={false}>
      <IconButton
        label={lessLabel}
        background="transparent"
        disabled={disabled || value <= min}
        onPress={() => {
          pressed();
          onChange(Math.max(min, value - 1));
        }}
      >
        <Minus size={18} color={colors.navy} strokeWidth={2} />
      </IconButton>
      {input ? (
        <TextInput
          style={[styles.value, styles.input]}
          value={input.text}
          onChangeText={(text) => input.onChangeText(text.replace(/\D/g, ''))}
          onEndEditing={input.onCommit}
          keyboardType="number-pad"
          inputMode="numeric"
          selectTextOnFocus
          editable={!disabled}
          maxLength={5}
          accessibilityLabel={input.label}
          testID="quantity-input"
        />
      ) : (
        <Text style={styles.value} accessibilityLabel={spoken}>
          {value}
        </Text>
      )}
      <IconButton
        label={moreLabel}
        background="transparent"
        disabled={disabled || value >= max}
        onPress={() => {
          pressed();
          if (onIncrease) onIncrease();
          else onChange(Math.min(max, value + 1));
        }}
      >
        <Plus size={18} color={colors.navy} strokeWidth={2} />
      </IconButton>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.navy,
    backgroundColor: colors.surface,
    flexShrink: 0,
  },
  value: { ...font(700), fontSize: 15, minWidth: 34, textAlign: 'center', color: colors.navy },
  // The typed field: a 48 × 48 target of its own (the audit checks only pressables).
  input: { minWidth: 48, minHeight: 48, padding: 0 },
});
