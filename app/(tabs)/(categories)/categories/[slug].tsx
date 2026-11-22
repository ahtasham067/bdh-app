// A category's products (/categories/<slug>[?brand=&search=]), with the brands in it as chips.
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { userMessage } from '@/api/errors';
import { useCategories } from '@/api/queries';
import { ScreenHeader } from '@/components/AppHeader';
import { CatalogNotFound } from '@/components/catalog/NotFound';
import { ProductList } from '@/components/catalog/ProductList';
import { Screen } from '@/components/Screen';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { LoadError, OfflineNothing } from '@/components/ui/States';
import { findBySlug } from '@/lib/categories';
import { useOnline } from '@/offline/network';

export default function CategoryScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const online = useOnline();
  const categories = useCategories();
  const category = categories.data ? findBySlug(categories.data, String(slug)) : undefined;
  if (category) return <ProductList page={{ kind: 'category', category }} />;
  if (categories.data) return <CatalogNotFound />;
  return (
    <Screen header={<ScreenHeader title="" back />}>
      <View style={styles.box}>
        {categories.isPending && online ? (
          <SkeletonCard />
        ) : !online ? (
          <OfflineNothing onRetry={() => categories.refetch()} />
        ) : (
          <LoadError message={userMessage(categories.error, { action: 'load the category' })} onRetry={() => categories.refetch()} />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ box: { padding: 16 } });
