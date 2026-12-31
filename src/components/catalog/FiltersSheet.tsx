// The Filters sheet (design 04-filters; the website's ListingFilters and chip rows): "Filter by
// category" chips, "Filter by brand" chips with the "All brands" link, Sort by and Price range (Min,
// Max, Apply), applied at once as on the website; Done closes it. The price applies on Apply (typing
// doesn't reload the list). The headings are the website's (the design has "Category" and "Brand").
import { router } from 'expo-router';
import { forwardRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ChevronDownIcon } from '@/components/ink/icons';
import { AlertText } from '@/components/ui/AlertText';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { Sheet, type SheetHandle } from '@/components/ui/Sheet';
import { targetSlop } from '@/components/ui/target';
import { BRANDS_PATH } from '@/lib/brands';
import { LISTING_SORTS, parsePriceBound, type ListingSort, type PriceRange } from '@/lib/listing-filters';
import { font } from '@/theme/fonts';
import { type } from '@/theme/type';
import { colors, space } from '@/theme/tokens';

export const PRICE_HINT = 'Enter prices in rupees, like 50 or 120.50.';

export interface ChipOption {
  key: string;
  label: string;
  count?: number;
  selected: boolean;
  onPress: () => void;
}

interface FiltersSheetProps {
  categories?: ChipOption[];
  brands?: ChipOption[];
  sort: ListingSort;
  onSortChange: (sort: ListingSort) => void;
  price: PriceRange;
  onPriceChange: (price: PriceRange) => void;
  onClose?: () => void;
}

function Label({ children }: { children: string }) {
  return (
    <Text style={styles.label} accessibilityRole="header">
      {children}
    </Text>
  );
}

function Chips({ options }: { options: ChipOption[] }) {
  return (
    <View style={styles.chips}>
      {options.map((option) => (
        <Chip key={option.key} label={option.label} count={option.count} selected={option.selected} onPress={option.onPress} />
      ))}
    </View>
  );
}

export const FiltersSheet = forwardRef<SheetHandle, FiltersSheetProps>(function FiltersSheet(
  { categories, brands, sort, onSortChange, price, onPriceChange, onClose },
  ref,
) {
  const [sortOpen, setSortOpen] = useState(false);
  const [min, setMin] = useState(price.min === null ? '' : String(price.min));
  const [max, setMax] = useState(price.max === null ? '' : String(price.max));
  const [problem, setProblem] = useState('');
  // Each Apply refused is said, the same words again too (src/a11y).
  const [refusals, setRefusals] = useState(0);
  // The fields follow the applied range (cleared from outside, e.g. Clear filters).
  const applied = `${price.min ?? ''}-${price.max ?? ''}`;
  const [shown, setShown] = useState(applied);
  if (shown !== applied) {
    setShown(applied);
    setMin(price.min === null ? '' : String(price.min));
    setMax(price.max === null ? '' : String(price.max));
  }
  const priced = price.min !== null || price.max !== null;
  const sortLabel = LISTING_SORTS.find((entry) => entry.value === sort)?.label ?? LISTING_SORTS[0].label;

  const apply = () => {
    const low = min.trim() === '' ? null : parsePriceBound(min);
    const high = max.trim() === '' ? null : parsePriceBound(max);
    if ((min.trim() !== '' && low === null) || (max.trim() !== '' && high === null)) {
      setProblem(PRICE_HINT);
      setRefusals((count) => count + 1);
      return;
    }
    setProblem('');
    onPriceChange(low !== null && high !== null && low > high ? { min: high, max: low } : { min: low, max: high });
  };

  const close = () => (ref && typeof ref === 'object' ? ref.current?.close() : undefined);

  return (
    <Sheet
      ref={ref}
      title="Filters"
      // Closed, the sheet forgets a refused price: drawn again on the next open, it would be said again.
      onClose={() => {
        setProblem('');
        onClose?.();
      }}
      footer={<Button label="Done" size="lg" block onPress={close} />}
      testID="filters-sheet"
    >
      {categories && categories.length > 0 ? (
        <>
          <Label>Filter by category</Label>
          <Chips options={categories} />
        </>
      ) : null}
      {brands && brands.length > 0 ? (
        <>
          <View style={styles.labelRow}>
            <Label>Filter by brand</Label>
            {/* As beside the website's heading; the sheet closes first, so it doesn't stay over Brands. */}
            <Pressable
              onPress={() => {
                close();
                router.push(BRANDS_PATH);
              }}
              accessibilityRole="link"
              style={styles.allBrandsTarget}
              testID="filters-all-brands"
            >
              <Text style={styles.allBrands}>All brands</Text>
            </Pressable>
          </View>
          <Chips options={brands} />
        </>
      ) : null}
      <Label>Sort by</Label>
      <Pressable
        onPress={() => setSortOpen((open) => !open)}
        accessibilityRole="button"
        accessibilityLabel={`Sort by: ${sortLabel}`}
        hitSlop={targetSlop(46)}
        accessibilityState={{ expanded: sortOpen }}
        style={styles.input}
      >
        <Text style={styles.inputText}>{sortLabel}</Text>
        <ChevronDownIcon size={18} />
      </Pressable>
      {sortOpen ? (
        <View style={styles.options}>
          {LISTING_SORTS.map((entry) => (
            <Pressable
              key={entry.value}
              onPress={() => {
                onSortChange(entry.value);
                setSortOpen(false);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: entry.value === sort }}
              style={[styles.option, entry.value === sort && styles.optionOn]}
            >
              <Text style={[styles.inputText, entry.value === sort && styles.optionOnText]}>{entry.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Label>Price range</Label>
      <View style={styles.priceRow}>
        <TextInput
          value={min}
          onChangeText={setMin}
          placeholder="Min"
          placeholderTextColor={colors.inkMuted}
          keyboardType="decimal-pad"
          accessibilityLabel="Lowest price"
          onSubmitEditing={apply}
          style={[styles.input, styles.priceInput, styles.inputText]}
          testID="price-min"
        />
        <TextInput
          value={max}
          onChangeText={setMax}
          placeholder="Max"
          placeholderTextColor={colors.inkMuted}
          keyboardType="decimal-pad"
          accessibilityLabel="Highest price"
          onSubmitEditing={apply}
          style={[styles.input, styles.priceInput, styles.inputText]}
          testID="price-max"
        />
        <Button label="Apply" tone="navy" onPress={apply} style={styles.apply} />
      </View>
      <AlertText style={styles.problem} announceKey={refusals}>
        {problem}
      </AlertText>
      {problem ? null : <Text style={[type.small, styles.muted]}>{PRICE_HINT}</Text>}
      {priced ? (
        <Button
          label="Clear price"
          tone="text"
          onPress={() => {
            setProblem('');
            onPriceChange({ min: null, max: null });
          }}
        />
      ) : null}
    </Sheet>
  );
});

const styles = StyleSheet.create({
  label: { ...font(800), fontSize: 14, color: colors.navy },
  labelRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space.md },
  allBrandsTarget: { minHeight: 48, justifyContent: 'center' },
  allBrands: { ...font(800), fontSize: 15, lineHeight: 20, color: colors.cobalt, textDecorationLine: 'underline' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.inkMuted,
    backgroundColor: colors.surface,
  },
  inputText: { ...font(500), fontSize: 16, color: colors.navy, flexShrink: 1 },
  options: { borderRadius: 14, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  option: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
  optionOn: { backgroundColor: colors.navy },
  optionOnText: { color: colors.surface },
  // Min, Max and Apply in one row while they fit; else Apply goes under them, as wide as both.
  priceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' },
  priceInput: { flexGrow: 1, flexShrink: 1, flexBasis: 104, paddingVertical: 0 },
  apply: { flexGrow: 1 },
  muted: { color: colors.inkMuted },
  problem: { ...font(700), fontSize: 13, color: colors.sale },
});
