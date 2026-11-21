// Home (/). Its sections are built in M2 step 7.
import { router } from 'expo-router';

import { HomeHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';
import { useWishlist } from '@/wishlist/wishlist';

export default function HomeScreen() {
  const wishlist = useWishlist();
  return (
    <Screen
      header={<HomeHeader wishlistCount={wishlist.length} onWishlist={() => router.push('/wishlist')} onSearch={() => router.push('/search')} />}
      testID="screen-home"
    />
  );
}
