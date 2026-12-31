// A line with something at its end (a price, a total, a button). While both fit they share the line; when
// they don't (a narrow phone, large text) the end goes under the words, still on the right.
import { StyleSheet } from 'react-native';

import { space } from '@/theme/tokens';

export const lineStyles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space.md, rowGap: space.xs },
  /** The words after a picture or a radio: at least 40% of the line, and all that is left. */
  words: { flexGrow: 1, flexShrink: 1, flexBasis: '40%' },
  end: { flexShrink: 1, marginLeft: 'auto', textAlign: 'right' },
});
