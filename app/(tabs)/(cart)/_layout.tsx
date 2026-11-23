// The Cart tab's own stack: the cart, then the order confirmation (with the tab bar, Cart selected, as
// in design 21). Checkout opens over the tabs (app/checkout.tsx).
import { Stack } from 'expo-router';

import { colors } from '@/theme/tokens';

export const unstable_settings = { anchor: 'cart' };

export default function CartStack() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.sky } }} />;
}
