// A brand's products (/brands/<slug>[?category=&search=]), with its categories as chips.
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ApiError, userMessage } from '@/api/errors';
import { useBrand } from '@/api/queries';
import { ScreenHeader } from '@/components/AppHeader';
import { CatalogNotFound } from '@/components/catalog/NotFound';
import { ProductList } from '@/components/catalog/ProductList';
import { Screen } from '@/components/Screen';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { LoadError, OfflineNothing } from '@/components/ui/States';
import { useOnline } from '@/offline/network';

export default function BrandScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const online = useOnline();
  const brand = useBrand(String(slug));
  if (brand.data) return <ProductList page={{ kind: 'brand', brand: brand.data }} />;
  if (brand.error instanceof ApiError && brand.error.status === 404) return <CatalogNotFound />;
  return (
    <Screen header={<ScreenHeader title="" back />}>
      <View style={styles.box}>
        {brand.isPending && online ? (
          <View testID="brand-loading">
            <SkeletonCard />
          </View>
        ) : !online ? (
          <OfflineNothing onRetry={() => brand.refetch()} />
        ) : (
          <LoadError message={userMessage(brand.error, { action: 'load the brand' })} onRetry={() => brand.refetch()} />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ box: { padding: 16 } });
