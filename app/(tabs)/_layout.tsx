// The five tabs (SCREENS_AND_FLOWS "Sitemap"; DESIGN_HANDOFF "Tabs → website pages"). Each tab is a
// stack: Home (/, /brands, /brands/<slug>), Categories (/categories, /categories/<slug>), Search
// (the search and /products), Cart (/cart, /order-confirmation/<id>) and Account (with /wishlist). The product screen opens over them.
import { Tabs } from 'expo-router';

import { TabBar } from '@/components/TabBar';

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="(home)" options={{ title: 'Home' }} />
      <Tabs.Screen name="(categories)" options={{ title: 'Categories' }} />
      <Tabs.Screen name="(search)" options={{ title: 'Search' }} />
      <Tabs.Screen name="(cart)" options={{ title: 'Cart' }} />
      <Tabs.Screen name="(account)" options={{ title: 'Account' }} />
    </Tabs>
  );
}
