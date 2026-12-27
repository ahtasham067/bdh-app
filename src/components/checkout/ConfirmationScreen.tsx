// Order confirmation (/order-confirmation/<id>; SCREENS_AND_FLOWS "Order confirmation"; designs 21 and
// 21b; the website's app/order-confirmation/[orderId]/client.tsx): "Order confirmed!", the WhatsApp note
// (while the shop confirms orders that way), the items, the shipping address with the delivery and
// payment, the server's bill, then what to do next. A guest's order is read with its link's token,
// kept in the phone's secure store only (never in a URL here, a log or a crash report: a website link's
// token is saved by src/navigation/incomingLink.ts before the screen opens); Copy link puts the website's
// link to this page on the clipboard. A customer's is read with their session, as Order details reads it
// (`['my-order', id]`, saved on the phone: offline, an order opened before still shows). The order
// itself is drawn by OrderView (shared with My orders' order details). After the first order placed on
// this phone, the notification explainer asks about order updates (NotificationExplainer).
import { router, useLocalSearchParams } from 'expo-router';
import Package from 'lucide-react-native/icons/package';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { ApiError, userMessage } from '@/api/errors';
import { useSettings } from '@/api/queries';
import { loginHref } from '@/auth/redirect';
import { getGuestToken } from '@/auth/session';
import { useSessionStatus } from '@/auth/useSession';
import { checkoutKeys, useOrder } from '@/checkout/hooks';
import { ScreenHeader } from '@/components/AppHeader';
import { OrderView } from '@/components/orders/OrderView';
import { NotificationExplainer } from '@/components/push/NotificationExplainer';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState, LoadError, OfflineNothing } from '@/components/ui/States';
import { guestLinkVersion, subscribeToGuestLinks } from '@/navigation/incomingLink';
import { useOnline } from '@/offline/network';
import { usePullToRefresh } from '@/offline/pullToRefresh';
import { useMyOrder } from '@/orders/hooks';
import { colors } from '@/theme/tokens';

// The website's words for its order view (app/order-confirmation/[orderId]/client.tsx).
const LOAD_ORDER = { action: 'see this order' };

export function ConfirmationScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const id = String(orderId ?? '');
  const online = useOnline();
  const signedIn = useSessionStatus() === 'signedIn';
  const settings = useSettings().data;
  const whatsapp = Boolean(settings?.whatsappConfirmation);
  // The guest's token for this order, from the secure store. It counts only for the order it was read for
  // (undefined until then): a screen reused for another order never asks with the last order's token. It is
  // read again when a link has saved one (src/navigation/incomingLink.ts), and a guest answer cached under
  // a token that has changed is dropped first.
  const client = useQueryClient();
  const links = useSyncExternalStore(subscribeToGuestLinks, guestLinkVersion);
  const [read, setRead] = useState<{ id: string; token: string | null } | null>(null);
  const last = useRef(read);
  useEffect(() => {
    last.current = read;
  }, [read]);
  useEffect(() => {
    let live = true;
    void Promise.resolve()
      .then(() => getGuestToken(id))
      .catch(() => null)
      .then((token) => {
        if (!live) return;
        const before = last.current;
        if (token && before?.id === id && before.token !== token) client.removeQueries({ queryKey: checkoutKeys.order(id, true) });
        setRead({ id, token });
      });
    return () => {
      live = false;
    };
  }, [id, links, client]);
  const token = read?.id === id ? read.token : undefined;
  const needsLogin = token === null && !signedIn;
  const guestOrder = useOrder(id, token, Boolean(token));
  const customerOrder = useMyOrder(id, token === null && signedIn);
  const order = token ? guestOrder : customerOrder;
  // A refetch ignores `enabled`: pull to refresh only once the order can be asked for.
  const refreshable = Boolean(token) || (token === null && signedIn);
  const pull = usePullToRefresh(order);
  const notFound = order.error instanceof ApiError && [401, 403, 404].includes(order.error.status);

  return (
    <Screen header={<ScreenHeader title="Order confirmation" />} testID="screen-order-confirmation">
      <ScrollView
        testID="confirmation-scroll"
        contentContainerStyle={styles.content}
        refreshControl={
          refreshable ? <RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={colors.navy} colors={[colors.navy]} /> : undefined
        }
      >
        {order.data ? (
          <OrderView
            mode="confirmation"
            order={order.data}
            guestToken={token ?? null}
            whatsapp={whatsapp}
            pickupOutlet={settings?.pickup}
            hours={settings?.storeHours}
          />
        ) : needsLogin ? (
          <EmptyState icon={<Package size={34} color={colors.navy} strokeWidth={2} />} title="Please log in to see this order." testID="confirmation-login">
            <Button label="Log in" tone="navy" size="lg" onPress={() => router.navigate(loginHref(`/order-confirmation/${id}`))} />
          </EmptyState>
        ) : notFound ? (
          <EmptyState icon={<Package size={34} color={colors.navy} strokeWidth={2} />} title="Order not found" testID="confirmation-not-found">
            <Button label="Back to shopping" size="lg" onPress={() => router.navigate('/products')} />
          </EmptyState>
        ) : !online && !order.isFetching ? (
          <OfflineNothing onRetry={() => void order.refetch()} />
        ) : order.isError ? (
          <LoadError message={userMessage(order.error, LOAD_ORDER)} onRetry={() => void order.refetch()} />
        ) : (
          <View style={styles.loading} testID="confirmation-loading" accessibilityLabel="Loading your order...">
            <Skeleton height={56} width={56} radius={999} />
            <Skeleton height={32} width={220} />
            <Skeleton height={140} radius={24} />
            <Skeleton height={160} radius={24} />
          </View>
        )}
      </ScrollView>
      {order.data ? <NotificationExplainer /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 24, gap: 12 },
  loading: { gap: 12 },
});
