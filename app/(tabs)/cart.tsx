// Cart (/cart). The cart, its quote and checkout are M3.
import { ScreenHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';

export default function CartScreen() {
  return <Screen header={<ScreenHeader title="Your cart" />} testID="screen-cart" />;
}
