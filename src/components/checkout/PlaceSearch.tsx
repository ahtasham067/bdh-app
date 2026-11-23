// "Search your city or area" (design 13 and 15; the website's place-search.tsx): suggestions from the
// shop's place search (Pakistan, 300 ms after typing rests, from 2 letters, one search session at a
// time), each with its pin; picking one asks for its position and puts the pin there. "Powered by
// Google" under the list.
import { MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { fetchPlace, type LatLng, type PlaceSuggestion } from '@/api/checkout';
import { userMessage } from '@/api/errors';
import { usePlaceSuggestions } from '@/checkout/hooks';
import { newKey } from '@/checkout/placeOrder';
import { SearchIcon } from '@/components/ink/icons';
import { TextField } from '@/components/ui/TextField';
import { colors, shadowCard } from '@/theme/tokens';
import { type } from '@/theme/type';

const FIND_PLACE = {
  action: 'find that place',
  byStatus: {
    429: 'Too many place searches. Please wait a few minutes, or set your location on the map.',
    502: "Place search isn't working right now. Please set your location on the map.",
  },
};

export function PlaceSearch({ onPlace, autoFocus = false }: { onPlace: (location: LatLng, place: string) => void; autoFocus?: boolean }) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(newKey);
  const [problem, setProblem] = useState<string | null>(null);
  const suggestions = usePlaceSuggestions(open ? text : '', session);
  const list = suggestions.data?.enabled === false ? [] : (suggestions.data?.suggestions ?? []);

  const choose = async (entry: PlaceSuggestion) => {
    setText(entry.label);
    setOpen(false);
    setProblem(null);
    try {
      const place = await fetchPlace(entry.placeId, session);
      onPlace({ lat: place.lat, lng: place.lng }, place.address || entry.label);
    } catch (error) {
      setProblem(userMessage(error, FIND_PLACE));
    } finally {
      // The next search is a new session (Google bills a session per search).
      setSession(newKey());
    }
  };

  const error = problem ?? (open && suggestions.isError ? userMessage(suggestions.error, FIND_PLACE) : null);
  return (
    <View style={styles.box}>
      <TextField
        label="Search your city or area"
        value={text}
        onChangeText={(value) => {
          setText(value);
          setOpen(true);
          setProblem(null);
        }}
        autoFocus={autoFocus}
        autoCorrect={false}
        returnKeyType="search"
        maxLength={100}
        error={error}
        right={<SearchIcon size={18} color={colors.navy} />}
        testID="place-search"
      />
      {open && list.length > 0 ? (
        <View style={styles.list} accessibilityLabel="Places">
          {list.map((entry) => (
            <Pressable
              key={entry.placeId}
              onPress={() => void choose(entry)}
              accessibilityRole="button"
              accessibilityLabel={[entry.main, entry.secondary].filter(Boolean).join(', ')}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={styles.ring}>
                <MapPin size={18} color={colors.navy} strokeWidth={2} />
              </View>
              <View style={styles.grow}>
                <Text style={type.label}>{entry.main || entry.label}</Text>
                {entry.secondary ? <Text style={[type.small, styles.muted]}>{entry.secondary}</Text> : null}
              </View>
            </Pressable>
          ))}
          <View style={styles.footer}>
            <Text style={[type.small, styles.muted]}>Powered by Google</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: 8 },
  list: { borderRadius: 22, backgroundColor: colors.surface, overflow: 'hidden', ...shadowCard },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  pressed: { backgroundColor: colors.skySoft },
  ring: { width: 36, height: 36, borderRadius: 999, backgroundColor: colors.pinkSoft, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1 },
  muted: { color: colors.inkMuted },
  footer: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 14 },
});
