// My orders (/orders; design 22, 41-empty-orders; the website's /orders): the logged-in customer's
// orders, newest first, 10 at a time with "Show more orders". Each card: its number and status pill
// (an online order's payment beside it: "Awaiting payment" or "Paid"; and "Pickup"), the day, item count, payment and phone, "+ delivery, to be confirmed by the shop"
// when the shop still sets it, the courier parcel with Track, the total and View details. Logged out:
// Log in, then back here. Offline: the last list loaded (saved 3 days), with when it was saved.
import { router } from 'expo-router';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import Package from 'lucide-react-native/icons/package';
import { useEffect } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import type { OrderDetails } from '@/api/checkout';
import { userMessage } from '@/api/errors';
import { loginHref } from '@/auth/redirect';
import { useSessionStatus } from '@/auth/useSession';
import { ScreenHeader } from '@/components/AppHeader';
import { openTracking } from '@/components/orders/OrderView';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState, LoadError, OfflineNothing, SavedBadge } from '@/components/ui/States';
import { Pill } from '@/components/ui/Tag';
import { formatCurrency } from '@/lib/currency';
import { useOnline } from '@/offline/network';
import { usePullToRefresh } from '@/offline/pullToRefresh';
import { formatOrderDay, paymentMethodLabel, paymentPill, parcelLine, statusPill } from '@/orders/format';
import { useMyOrders } from '@/orders/hooks';
import { font } from '@/theme/fonts';
import { colors, shadowCard } from '@/theme/tokens';
import { type } from '@/theme/type';

const LOAD_ORDERS = { action: 'load your orders' };

/** "19 Nov 2026 · 3 items · COD · 0300 1234567". */
export function orderMeta(order: OrderDetails): string {
  const count = order.items.length;
  const payment = !order.paymentMethod || order.paymentMethod === 'cod' ? 'COD' : paymentMethodLabel(order.paymentMethod);
  const phone = order.userPhoneNumber || order.shippingAddress?.phone;
  return [order.createdAt ? formatOrderDay(order.createdAt) : null, `${count} item${count === 1 ? '' : 's'}`, payment, phone].filter(Boolean).join(' · ');
}

export function OrderCard({ order }: { order: OrderDetails }) {
  const pill = statusPill(order.status, order.paymentStatus);
  const payment = paymentPill(order.paymentStatus);
  return (
    <View style={styles.card} testID={`order-${order.id}`}>
      <View style={styles.between}>
        <Text style={styles.title} accessibilityRole="header">
          Order #{order.id}
        </Text>
        <View style={styles.pills}>
          <Pill label={pill.label} tone={pill.tone} name={`Order status: ${pill.label}`} />
          {payment ? <Pill label={payment.label} tone={payment.tone} name={`Payment: ${payment.label}`} /> : null}
          {order.deliveryType === 'pickup' ? <Pill label="Pickup" tone="violet" /> : null}
        </View>
      </View>
      <Text style={[type.small, styles.muted]}>{orderMeta(order)}</Text>
      {order.deliveryChargePending ? <Text style={[type.small, styles.soft]}>+ delivery, to be confirmed by the shop</Text> : null}
      {order.shipment ? (
        <Text style={[type.small, styles.soft]}>
          {parcelLine(order.shipment)} ·{' '}
          <Text style={styles.link} accessibilityRole="link" onPress={() => openTracking(order.shipment?.trackingNumber)} suppressHighlighting>
            Track
          </Text>
        </Text>
      ) : null}
      <View style={styles.between}>
        <Text style={type.price} accessibilityLabel={`Total, ${formatCurrency(order.total ?? order.subtotal)}`}>
          {formatCurrency(order.total ?? order.subtotal)}
        </Text>
        <Button
          label="View details"
          tone="outline"
          size="sm"
          accessibilityLabel={`View details of order ${order.id}`}
          onPress={() => router.push(`/orders/${order.id}`)}
        />
      </View>
    </View>
  );
}

function Loading() {
  return (
    <View style={styles.list} testID="orders-loading" accessibilityLabel="Loading your orders...">
      {[0, 1, 2].map((key) => (
        <View key={key} style={[styles.card, styles.skeleton]}>
          <Skeleton width="40%" height={20} />
          <Skeleton width="80%" height={14} />
          <Skeleton width="30%" height={22} />
        </View>
      ))}
    </View>
  );
}

export function OrdersScreen() {
  const status = useSessionStatus();
  const signedIn = status === 'signedIn';
  const online = useOnline();
  const query = useMyOrders(signedIn);
  const orders = query.data?.pages.flatMap((page) => page.orders) ?? [];

  useEffect(() => {
    if (status === 'signedOut') router.replace(loginHref('/orders'));
  }, [status]);

  const retry = () => void query.refetch();
  const pull = usePullToRefresh(query);

  let body;
  if (query.data && orders.length === 0) {
    body = (
      <View style={styles.list}>
        <EmptyState
          icon={<Package size={34} color={colors.navy} strokeWidth={2} />}
          title="No orders yet"
          text="Start shopping to place your first order"
          testID="orders-empty"
        >
          <Button label="Start shopping" size="lg" onPress={() => router.navigate('/products')} />
        </EmptyState>
      </View>
    );
  } else if (query.data) {
    body = (
      <FlatList
        data={orders}
        keyExtractor={(order) => order.id}
        renderItem={({ item }) => <OrderCard order={item} />}
        contentContainerStyle={styles.list}
        testID="orders-list"
        refreshControl={
          // A refetch ignores `enabled`: pull to refresh only while logged in.
          signedIn ? <RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={colors.navy} colors={[colors.navy]} /> : undefined
        }
        ListHeaderComponent={!online ? <SavedBadge updatedAt={query.dataUpdatedAt} /> : undefined}
        ListFooterComponent={
          query.hasNextPage ? (
            <Button
              label={query.isFetchingNextPage ? 'Loading...' : 'Show more orders'}
              tone="outline"
              size="lg"
              block
              busy={query.isFetchingNextPage}
              // Loading the next page while the list refreshes would cancel the refresh.
              disabled={!online || query.isRefetching}
              iconAfter={query.isFetchingNextPage ? undefined : <ChevronDown size={18} color={colors.navy} strokeWidth={2} />}
              onPress={() => void query.fetchNextPage()}
            />
          ) : undefined
        }
      />
    );
  } else if (!online && !query.isFetching) {
    body = (
      <View style={styles.list}>
        <OfflineNothing onRetry={retry} />
      </View>
    );
  } else if (query.isError) {
    body = (
      <View style={styles.list}>
        <LoadError message={userMessage(query.error, LOAD_ORDERS)} onRetry={retry} />
      </View>
    );
  } else {
    body = <Loading />;
  }

  return (
    <Screen header={<ScreenHeader title="My orders" back />} testID="screen-orders">
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingTop: 12, paddingBottom: 32, gap: 12 },
  card: { gap: 8, padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  skeleton: { gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6, flexShrink: 1 },
  title: { ...type.cardTitle, ...font(900), flexShrink: 0 },
  muted: { color: colors.inkMuted },
  soft: { color: colors.inkSoft },
  link: { ...font(800), color: colors.cobalt, textDecorationLine: 'underline' },
});
