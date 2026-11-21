// Home (/): the header with the logo. Its content (hero, brand strip, featured, newest) is M2.
import { HomeHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';

export default function HomeScreen() {
  return <Screen header={<HomeHeader />} testID="screen-home" />;
}
