// The Search tab's own stack: its screens open inside the tab, with the tab bar showing.
import { Stack } from 'expo-router';

import { colors } from '@/theme/tokens';

export const unstable_settings = { initialRouteName: 'search' };

export default function SearchStack() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.sky } }} />;
}
