// The Categories tab's own stack: its screens open inside the tab, with the tab bar showing.
import { Stack } from 'expo-router';

import { colors } from '@/theme/tokens';

export const unstable_settings = { initialRouteName: 'categories/index' };

export default function CategoriesStack() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.sky } }} />;
}
