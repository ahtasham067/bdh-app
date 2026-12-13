// A category or brand that no longer exists (or a wrong link): the website's 404 wording and a way on.
import { router } from 'expo-router';
import Package from 'lucide-react-native/icons/package';

import { ScreenHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/States';
import { colors } from '@/theme/tokens';

export function CatalogNotFound() {
  return (
    <Screen header={<ScreenHeader title="" back />} testID="catalog-not-found">
      <EmptyState icon={<Package size={34} color={colors.navy} strokeWidth={2} />} title="We couldn't find what you're looking for. It may have been removed.">
        <Button label="Browse all products" size="lg" onPress={() => router.replace('/products')} />
      </EmptyState>
    </Screen>
  );
}
