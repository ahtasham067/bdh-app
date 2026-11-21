// A category's products (/categories/<slug>): built in a later M2 step.
import { ScreenHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';

export default function CategoryScreen() {
  return <Screen header={<ScreenHeader title="Category" back />} />;
}
