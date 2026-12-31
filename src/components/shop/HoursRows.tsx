// The shop's opening hours, a line for each run of days: Home, Stores and Contact ("Store hours") and
// the checkout's Pickup. The days and their hours share a line while both fit; otherwise the hours go
// under the days. A day with a break has each opening on its own line ("8:00 – 11:00 AM and" over
// "3:00 – 9:00 PM"), so an opening is never cut in two.
import { StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';

import { hoursRows, type StoreHours } from '@/lib/store-hours';
import { space } from '@/theme/tokens';

const NBSP = '\u00a0';

/** The website's words for a day's hours, with the breaks where they read well. */
export function hoursLines(value: string): string {
  return value.replace(/ and /g, ' and\n').replace(/ (?=(AM|PM)\b)/g, NBSP);
}

export function HoursRows({ hours, dayStyle, timeStyle }: { hours: StoreHours; dayStyle: StyleProp<TextStyle>; timeStyle: StyleProp<TextStyle> }) {
  return (
    <View style={styles.rows}>
      {hoursRows(hours).map((row) => (
        <View key={row.label} style={styles.row} testID="hours-row">
          <Text style={[dayStyle, styles.day]}>{row.label}</Text>
          <Text style={[timeStyle, styles.time]}>{hoursLines(row.value)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md },
  day: { flexShrink: 1 },
  // Fills what is left of its line, so the hours end at the same edge beside the days or under them.
  time: { flexGrow: 1, flexShrink: 1, textAlign: 'right' },
});
