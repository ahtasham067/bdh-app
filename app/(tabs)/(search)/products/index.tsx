// Search results (/products): built in a later M2 step.
import { ScreenHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';

export default function ProductsScreen() {
  return <Screen header={<ScreenHeader title="Products" back />} />;
}
