// Categories (/categories). The list itself is M2.
import { ScreenHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';

export default function CategoriesScreen() {
  return <Screen header={<ScreenHeader title="Categories" />} testID="screen-categories" />;
}
