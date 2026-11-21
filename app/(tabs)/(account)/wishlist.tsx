// Wishlist (/wishlist): built in a later M2 step.
import { ScreenHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';

export default function WishlistScreen() {
  return <Screen header={<ScreenHeader title="Your wishlist" back />} />;
}
