// Order details (/orders/<id>; design 23): one of the customer's orders, from My orders, drawn by
// OrderView as the website's order page draws it. While it loads, the copy from My orders shows; it is
// saved 3 days for offline (the 20 newest), and forgotten on logout. Logged out: Log in, then back here.
import { router, useLocalSearchParams } from 'expo-router';
import Package from 'lucide-react-native/icons/package';
import { useEffect } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { ApiError, userMessage } from '@/api/errors';
import { useSettings } from '@/api/queries';
import { loginHref } from '@/auth/redirect';
import { useSessionStatus } from '@/auth/useSession';
import { ScreenHeader } from '@/components/AppHeader';
import { OrderView } from '@/components/orders/OrderView';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState, LoadError, OfflineNothing } from '@/components/ui/States';
import { useOnline } from '@/offline/network';
import { usePullToRefresh } from '@/offline/pullToRefresh';
import { useMyOrder } from '@/orders/hooks';
import { colors } from '@/theme/tokens';

export function OrderDetailsScreen() {
  const { id: param } = useLocalSearchParams<{ id: string }>();
  const id = String(param ?? '');
  const status = useSessionStatus();
  const online = useOnline();
  const settings = useSettings().data;
  const order = useMyOrder(id, status === 'signedIn');
  const pull = usePullToRefresh(order);
  const notFound = order.error instanceof ApiError && (order.error.status === 404 || order.error.status === 403);

  useEffect(() => {
    if (status === 'signedOut') router.replace(loginHref(`/orders/${id}`));
  }, [status, id]);

  return (
    <Screen header={<ScreenHeader title={`Order #${id}`} back />} testID="screen-order-details">
      <ScrollView
        testID="order-details-scroll"
        contentContainerStyle={styles.content}
        refreshControl={
          // A refetch ignores `enabled`: pull to refresh only while logged in.
          status === 'signedIn' ? (
            <RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={colors.navy} colors={[colors.navy]} />
          ) : undefined
        }
      >
        {order.data ? (
          <OrderView mode="details" order={order.data} pickupOutlet={settings?.pickup} hours={settings?.storeHours} />
        ) : notFound ? (
          <EmptyState icon={<Package size={34} color={colors.navy} strokeWidth={2} />} title="Order not found" testID="order-not-found">
            <Button label="Back to shopping" size="lg" onPress={() => router.navigate('/products')} />
          </EmptyState>
        ) : !online && !order.isFetching ? (
          <OfflineNothing onRetry={() => void order.refetch()} />
        ) : order.isError ? (
          <LoadError message={userMessage(order.error, { action: 'load your order' })} onRetry={() => void order.refetch()} />
        ) : (
          <View style={styles.loading} testID="order-loading" accessibilityLabel="Loading your order...">
            <Skeleton height={56} width={56} radius={999} />
            <Skeleton height={32} width={220} />
            <Skeleton height={140} radius={24} />
            <Skeleton height={160} radius={24} />
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 24, gap: 12 },
  loading: { gap: 12 },
});
