// Product (/products/<slug>): built in a later M2 step.
import { ScreenHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';

export default function ProductScreen() {
  return <Screen header={<ScreenHeader title="Product" back />} />;
}
