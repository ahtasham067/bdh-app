// The search pill (kit.css .search): "Search products..." with the navy search button on the right
// and, while it holds text, a clear button. As a field it types in place; as a button (Home's header)
// it opens the Search tab.
import { forwardRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

import { CloseIcon, SearchIcon } from '@/components/ink/icons';
import { IconButton } from '@/components/ui/IconButton';
import { font } from '@/theme/fonts';
import { colors } from '@/theme/tokens';

const PLACEHOLDER = 'Search products...';

interface SearchFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit?: () => void;
  autoFocus?: boolean;
  height?: number;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export type SearchFieldRef = ComponentRef<typeof TextInput>;

export const SearchField = forwardRef<SearchFieldRef, SearchFieldProps>(function SearchField(
  { value, onChangeText, onSubmit, autoFocus, height = 48, placeholder = PLACEHOLDER, style, testID },
  ref,
) {
  return (
    <View style={[styles.pill, pill(height), style]}>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        placeholder={placeholder}
        placeholderTextColor={colors.inkMuted}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        autoFocus={autoFocus}
        maxLength={100}
        accessibilityLabel="Search products"
        style={styles.input}
        testID={testID}
      />
      {value ? (
        <IconButton label="Clear" background="transparent" size={40} onPress={() => onChangeText('')}>
          <CloseIcon size={18} color={colors.navy} />
        </IconButton>
      ) : null}
      <Pressable onPress={onSubmit} accessibilityRole="button" accessibilityLabel="Search" style={[styles.go, goEnd(height)]}>
        <SearchIcon size={20} color={colors.surface} strokeWidth={2.2} />
      </Pressable>
    </View>
  );
});

/** The same pill as a button: Home's header search, which opens the Search tab. */
export function SearchButton({ onPress, height = 48 }: { onPress: () => void; height?: number }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="search" accessibilityLabel="Search products" style={[styles.pill, pill(height)]} testID="home-search">
      <Text style={[styles.input, styles.placeholder]}>{PLACEHOLDER}</Text>
      <View style={[styles.go, goEnd(height), { width: 56 }]}>
        <SearchIcon size={22} color={colors.surface} strokeWidth={2.2} />
      </View>
    </Pressable>
  );
}

/** Round ends for one line. When large text takes two, the corners stay these, so they never cut into the words. */
const pill = (height: number) => ({ minHeight: height, borderRadius: height / 2 });
/** The navy button is the pill's right end. */
const goEnd = (height: number) => ({ minHeight: height, borderTopRightRadius: height / 2, borderBottomRightRadius: height / 2 });

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, paddingLeft: 18, overflow: 'hidden' },
  input: { flex: 1, ...font(500), fontSize: 16, color: colors.navy, paddingVertical: 0 },
  placeholder: { color: colors.inkMuted },
  go: {
    width: 52,
    alignSelf: 'stretch',
    backgroundColor: colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
