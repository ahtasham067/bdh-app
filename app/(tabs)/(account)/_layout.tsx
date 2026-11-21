// The Account tab's own stack: its screens open inside the tab, with the tab bar showing.
import { Stack } from 'expo-router';

import { colors } from '@/theme/tokens';

export const unstable_settings = { initialRouteName: 'account/index' };

export default function AccountStack() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.sky } }} />;
}
