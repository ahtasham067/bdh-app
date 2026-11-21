// The Account tab's own stack: My orders, Notifications and Delete account open inside it (M4, M5).
import { Stack } from 'expo-router';

import { colors } from '@/theme/tokens';

export default function AccountLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.sky } }} />;
}
