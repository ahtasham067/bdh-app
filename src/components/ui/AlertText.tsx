// A short message in red under what it is about (a price that can't be used, the address limit), with
// the alert role, said to VoiceOver and TalkBack when it appears or changes (src/a11y). It draws
// nothing while it has no text; kept mounted, `hold` stops one that comes back the same from being said
// again.
import { Text, type StyleProp, type TextStyle } from 'react-native';

import { useAnnouncement } from '@/a11y/useAnnouncement';

export function AlertText({
  children,
  style,
  hold,
  testID,
}: {
  children: string | null | undefined;
  style?: StyleProp<TextStyle>;
  hold?: boolean;
  testID?: string;
}) {
  useAnnouncement(children, { hold });
  if (!children) return null;
  return (
    <Text style={style} accessibilityRole="alert" testID={testID}>
      {children}
    </Text>
  );
}
