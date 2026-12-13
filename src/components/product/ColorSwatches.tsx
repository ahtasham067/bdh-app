// A card's colors (the website's ColorSwatches; kit .swatch): up to 3 swatches in a row on phones,
// then "+N" for the rest, which opens the options sheet. A swatch's fill is the product's own color
// from the API (data, not a theme colour). Each has a 44 pt target.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { cardSwatches, type ProductJson } from '@/lib/client/purchase';
import { font } from '@/theme/fonts';
import { targetSlop } from '@/components/ui/target';
import { colors } from '@/theme/tokens';

/** Swatches in a card row on phones (the card is ~150 pt wide). */
const PHONE_ROW = 3;

interface ColorSwatchesProps {
  name: string;
  colors: NonNullable<ProductJson['colors']>;
  value: string | null;
  onChange: (color: string) => void;
  onMore: () => void;
  disabled?: boolean;
}

export function ColorSwatches({ name, colors: options, value, onChange, onMore, disabled = false }: ColorSwatchesProps) {
  const { shown, more } = cardSwatches(options.length, PHONE_ROW);
  return (
    <View style={styles.row} accessibilityLabel={`Colors of ${name}`}>
      {options.slice(0, shown).map((color) => {
        const picked = value === color.name;
        return (
          <Pressable
            key={color.name}
            onPress={() => onChange(color.name)}
            disabled={disabled}
            hitSlop={targetSlop(SWATCH)}
            accessibilityRole="button"
            accessibilityLabel={color.name}
            accessibilityState={{ selected: picked, disabled }}
            style={[styles.swatch, { backgroundColor: color.hex }, picked && styles.picked, disabled && styles.disabled]}
          />
        );
      })}
      {more > 0 ? (
        <Pressable
          onPress={onMore}
          disabled={disabled}
          hitSlop={targetSlop(MORE_LINE)}
          style={styles.moreBox}
          accessibilityRole="button"
          accessibilityLabel={`More colors of ${name}`}
          accessibilityHint={`${more} more ${more === 1 ? 'color' : 'colors'}`}
        >
          <Text style={styles.more}>+{more}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A swatch's circle, and the "+N" line. Each takes taps on 48 × 48 (they overlap their neighbours' edges). */
const SWATCH = 18;
const MORE_LINE = 16;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 22 },
  swatch: {
    width: SWATCH,
    height: SWATCH,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: colors.surface,
    outlineWidth: 1,
    outlineColor: colors.inkMuted,
    outlineStyle: 'solid',
  },
  picked: { outlineWidth: 2, outlineColor: colors.navy },
  disabled: { opacity: 0.4 },
  moreBox: { minHeight: MORE_LINE, justifyContent: 'center' },
  more: { ...font(800), fontSize: 12, lineHeight: MORE_LINE, color: colors.inkSoft, paddingHorizontal: 2 },
});
