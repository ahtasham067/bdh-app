// A brand's products (/brands/<slug>): built in a later M2 step.
import { ScreenHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';

export default function BrandScreen() {
  return <Screen header={<ScreenHeader title="Brand" back />} />;
}
