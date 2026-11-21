// Brands (/brands): built in a later M2 step.
import { ScreenHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';

export default function BrandsScreen() {
  return <Screen header={<ScreenHeader title="Brands" back />} />;
}
