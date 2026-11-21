// Search (/products). The search field, "Search in" and the results are M2.
import { ScreenHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';

export default function SearchScreen() {
  return <Screen header={<ScreenHeader title="Search" />} testID="screen-search" />;
}
