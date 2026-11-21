// Account. Its rows (log in, my orders, wishlist, shop, help) are M4.
import { ScreenHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';

export default function AccountScreen() {
  return <Screen header={<ScreenHeader title="Account" />} testID="screen-account" />;
}
