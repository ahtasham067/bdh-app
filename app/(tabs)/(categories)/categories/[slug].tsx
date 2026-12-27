// A category's products (/categories/<slug>[?brand=&search=]), with the brands in it as chips.
import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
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
  // A slug a saved list lacks may be a category added since (the list stays fresh for an hour): the list is
  // asked for once more, and only an answer since this screen opened says "not found" (as the product
  // list's filters are checked, ProductList useCheckedFilter).
  const unknownSaved = Boolean(categories.data) && !category;
  const answered = categories.isFetchedAfterMount && !categories.isError;
  const askAgain = unknownSaved && online && !categories.isFetchedAfterMount;
  useEffect(() => {
    if (askAgain && !categories.isFetching) void categories.refetch();
  }, [askAgain, categories]);
  if (category) return <ProductList page={{ kind: 'category', category }} />;
  if (unknownSaved && answered) return <CatalogNotFound />;
  return (
    <Screen header={<ScreenHeader title="" back />}>
      <View style={styles.box}>
        {categories.isFetching || askAgain || (categories.isPending && online) ? (
          <View testID="category-loading">
            <SkeletonCard />
          </View>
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
