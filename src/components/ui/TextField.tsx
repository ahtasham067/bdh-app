// A form field (kit.css .field/.input/.textarea; the website's Field): its label, the input (46 high,
// 14 radius, 1.5 rim: navy while typing, red with an error), a hint under it, the error in red (said
// to VoiceOver and TalkBack as it appears or changes, src/a11y) and, for the instructions, a character counter.
import { forwardRef, useState, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { useAnnouncement } from '@/a11y/useAnnouncement';
import { font } from '@/theme/fonts';
import { colors } from '@/theme/tokens';
import { type } from '@/theme/type';

export interface TextFieldProps extends Omit<TextInputProps, 'style' | 'multiline'> {
  label: string;
  hint?: string;
  error?: string | null;
  multiline?: boolean;
  /** "0 / 500", under the field on the right. */
  counter?: string;
  counterError?: boolean;
  /** An icon inside the field, on the right (the place search). */
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export type TextFieldRef = ComponentRef<typeof TextInput>;

export const TextField = forwardRef<TextFieldRef, TextFieldProps>(function TextField(
  { label, hint, error, multiline = false, counter, counterError = false, right, style, onFocus, onBlur, testID, ...input },
  ref,
) {
  const [focused, setFocused] = useState(false);
  useAnnouncement(error);
  const spoken = label.replace(/ \*$/, '');
  return (
    <View style={[styles.field, style]}>
      <Text style={type.label}>{label}</Text>
      <View style={[styles.input, multiline && styles.area, focused && styles.focused, Boolean(error) && styles.wrong]}>
        <TextInput
          ref={ref}
          {...input}
          testID={testID}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          placeholderTextColor={colors.inkMuted}
          accessibilityLabel={label.endsWith(' *') ? `${spoken}, required` : spoken}
          accessibilityHint={hint}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[styles.text, multiline && styles.areaText]}
        />
        {right}
      </View>
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {hint ? <Text style={[type.small, styles.hint]}>{hint}</Text> : null}
      {counter ? <Text style={[type.small, styles.counter, counterError && styles.counterError]}>{counter}</Text> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  field: { gap: 6 },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.inkMuted,
    backgroundColor: colors.surface,
  },
  area: { minHeight: 96, alignItems: 'flex-start', paddingVertical: 10 },
  focused: { borderColor: colors.navy },
  wrong: { borderColor: colors.sale },
  text: { flex: 1, ...font(500), fontSize: 16, color: colors.navy, paddingVertical: 10 },
  areaText: { minHeight: 74, paddingVertical: 2 },
  error: { ...font(700), fontSize: 13, lineHeight: 18, color: colors.sale },
  hint: { color: colors.inkMuted },
  counter: { color: colors.inkMuted, textAlign: 'right' },
  counterError: { ...font(700), color: colors.sale },
});
