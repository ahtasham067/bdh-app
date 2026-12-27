// "City *" (the website's city-picker.tsx): the courier's cities (GET /api/cities), chosen from a
// searchable list in a sheet ("Search cities..."). A name that starts with what is typed comes first,
// then names that contain it; dots and extra spaces don't count. The city is kept as the list writes it.
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import Check from 'lucide-react-native/icons/check';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAnnouncement } from '@/a11y/useAnnouncement';
import { SearchIcon } from '@/components/ink/icons';
import { Sheet, type SheetHandle } from '@/components/ui/Sheet';
import { targetSlop } from '@/components/ui/target';
import { font } from '@/theme/fonts';
import { colors } from '@/theme/tokens';
import { type } from '@/theme/type';

export const NO_CITY_FOUND = 'No city found. Choose the nearest city.';
export const NO_CITIES = 'No cities yet.';

/** Lower case, dots removed, spaces collapsed (the website's squash). */
const squash = (text: string) => text.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();

/** The cities for what is typed: names starting with it first, then names containing it, in the list's order. */
export function matchCities(cities: readonly string[], query: string): string[] {
  const wanted = squash(query);
  if (!wanted) return [...cities];
  const starts = cities.filter((name) => squash(name).startsWith(wanted));
  const contains = cities.filter((name) => !squash(name).startsWith(wanted) && squash(name).includes(wanted));
  return [...starts, ...contains];
}

export function CityPicker({
  cities,
  value,
  onChange,
  error,
  hint,
}: {
  cities: readonly string[];
  /** The chosen city as the list writes it; '' for none. */
  value: string;
  onChange: (city: string) => void;
  error?: string | null;
  hint?: string | null;
}) {
  const sheet = useRef<SheetHandle>(null);
  const [query, setQuery] = useState('');
  useAnnouncement(error);
  const shown = matchCities(cities, query);
  const choose = (city: string) => {
    onChange(city);
    setQuery('');
    sheet.current?.close();
  };
  return (
    <View style={styles.field}>
      <Text style={type.label}>City *</Text>
      <Pressable
        onPress={() => sheet.current?.open()}
        accessibilityRole="button"
        accessibilityLabel={`City, required, ${value || 'not chosen'}`}
        hitSlop={targetSlop(46)}
        accessibilityHint="Opens the list of cities"
        style={[styles.input, Boolean(error) && styles.wrong]}
        testID="city-picker"
      >
        <Text style={[styles.value, !value && styles.placeholder]} numberOfLines={1}>
          {value || 'Choose your city'}
        </Text>
        <ChevronDown size={18} color={colors.navy} strokeWidth={2} />
      </Pressable>
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {hint ? <Text style={[type.small, styles.hint]}>{hint}</Text> : null}
      <Sheet ref={sheet} title="Choose your city" onClose={() => setQuery('')} testID="city-sheet">
        <View style={styles.search}>
          <BottomSheetTextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search cities..."
            placeholderTextColor={colors.inkMuted}
            accessibilityLabel="Search cities"
            autoCorrect={false}
            style={styles.searchText}
          />
          <SearchIcon size={18} color={colors.navy} />
        </View>
        {shown.length === 0 ? (
          <Text style={[type.body, styles.empty]}>{cities.length === 0 ? NO_CITIES : NO_CITY_FOUND}</Text>
        ) : (
          <View accessibilityRole="radiogroup" accessibilityLabel="Cities">
            {shown.map((city) => (
              <Pressable
                key={city}
                onPress={() => choose(city)}
                accessibilityRole="radio"
                accessibilityState={{ checked: city === value }}
                accessibilityLabel={city}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <Text style={[type.body, styles.grow]}>{city}</Text>
                {city === value ? <Check size={18} color={colors.navy} strokeWidth={2.4} /> : null}
              </Pressable>
            ))}
          </View>
        )}
      </Sheet>
    </View>
  );
}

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
  wrong: { borderColor: colors.sale },
  value: { flex: 1, ...font(500), fontSize: 16, color: colors.navy },
  placeholder: { color: colors.inkMuted },
  error: { ...font(700), fontSize: 13, lineHeight: 18, color: colors.sale },
  hint: { color: colors.inkMuted },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.navy,
    backgroundColor: colors.surface,
    marginBottom: 8,
  },
  searchText: { flex: 1, ...font(500), fontSize: 16, color: colors.navy, paddingVertical: 10 },
  empty: { color: colors.inkMuted, paddingVertical: 16, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: colors.line },
  pressed: { backgroundColor: colors.skySoft },
  grow: { flex: 1 },
});
