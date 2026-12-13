// A directory of tiles (the website's TileDirectory): past 12 a field narrows it by name ("Find a
// brand"), "No brand matches “x”." when nothing does, and an empty state with Browse all products.
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { SearchIcon } from '@/components/ink/icons';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/States';
import { font } from '@/theme/fonts';
import { type } from '@/theme/type';
import { colors } from '@/theme/tokens';

/** Past this many, the list gets a filter field. */
export const FILTER_FROM = 12;

export interface DirectoryItem {
  key: string | number;
  name: string;
}

interface DirectoryProps<T extends DirectoryItem> {
  noun: string;
  items: T[];
  emptyText: string;
  emptyIcon: ReactNode;
  renderItems: (items: T[]) => ReactNode;
}

export function Directory<T extends DirectoryItem>({ noun, items, emptyText, emptyIcon, renderItems }: DirectoryProps<T>) {
  const [query, setQuery] = useState('');
  const wanted = query.trim().toLocaleLowerCase();
  const shown = wanted ? items.filter((item) => item.name.toLocaleLowerCase().includes(wanted)) : items;
  if (items.length === 0) {
    return (
      <EmptyState icon={emptyIcon} title={emptyText}>
        <Button label="Browse all products" size="lg" onPress={() => router.push('/products')} />
      </EmptyState>
    );
  }
  return (
    <View style={styles.box}>
      {items.length > FILTER_FROM ? (
        <View style={styles.field}>
          <Text style={type.label}>Find a {noun}</Text>
          <View style={styles.input}>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={`Type a ${noun} name`}
              placeholderTextColor={colors.inkMuted}
              accessibilityLabel={`Find a ${noun}`}
              autoCorrect={false}
              autoCapitalize="none"
              style={styles.text}
            />
            <SearchIcon size={18} color={colors.inkMuted} />
          </View>
        </View>
      ) : null}
      {shown.length > 0 ? renderItems(shown) : <Text style={[type.body, styles.none]}>{`No ${noun} matches “${query.trim()}”.`}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 12 },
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
  text: { flex: 1, ...font(500), fontSize: 16, color: colors.navy, paddingVertical: 0 },
  none: { textAlign: 'center', paddingVertical: 24, color: colors.inkMuted },
});
