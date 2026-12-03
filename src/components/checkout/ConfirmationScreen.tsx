// Order confirmation (/order-confirmation/<id>; SCREENS_AND_FLOWS "Order confirmation"; designs 21 and
// 21b; the website's app/order-confirmation/[orderId]/client.tsx): "Order confirmed!", the WhatsApp note
// (while the shop confirms orders that way), the items, the shipping address with the delivery and
// payment, the server's bill, then what to do next. A guest's order is read with its link's token,
// kept in the phone's secure store only (never in a URL here, a log or a crash report); Copy link puts
// the website's link to this page on the clipboard. A customer's is read with their session.
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { CircleCheck, Copy, Package } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { OrderDetails, PickupOutlet } from '@/api/checkout';
import { ApiError, userMessage } from '@/api/errors';
import { useSettings } from '@/api/queries';
import { loginHref } from '@/auth/redirect';
import { getGuestToken } from '@/auth/session';
import { useSessionStatus } from '@/auth/useSession';
import { useOrder } from '@/checkout/hooks';
import { ScreenHeader } from '@/components/AppHeader';
import { BillRows } from '@/components/cart/BillRows';
import { ProductImage } from '@/components/product/ProductImage';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState, LoadError, OfflineNothing, Ring } from '@/components/ui/States';
import { formatCurrency } from '@/lib/currency';
import { formatDeliverySlot } from '@/lib/delivery-slots';
import { NORMAL_DELIVERY_SLOT, PICKUP_SLOT } from '@/lib/delivery-type';
import { PickupDetails } from '@/components/checkout/DeliveryChoice';
import { ONLINE_METHODS } from '@/lib/payments';
import { lineTotal } from '@/lib/money';
import type { StoreHours } from '@/lib/store-hours';
import { siteUrl } from '@/navigation/links';
import { useOnline } from '@/offline/network';
import { font } from '@/theme/fonts';
import { colors, shadowCard } from '@/theme/tokens';
import { type } from '@/theme/type';

const LOAD_ORDER = { action: 'load your order' };
export const KEEP_LINK = 'Keep this page’s link to check your order later.';

/** "Cash on delivery", or the online way paid (lib/client/orders.ts paymentMethodLabel). */
export function paymentLabel(method: string): string {
  if (!method || method === 'cod') return 'Cash on delivery';
  return ONLINE_METHODS.find((entry) => entry.value === method)?.label ?? method;
}

/** The four steps after an order (the guest's first one is about the link). */
export function nextSteps(guest: boolean, method: string): string[] {
  return [
    guest ? 'Keep this page’s link: it is how you can see your order again' : 'You will receive a confirmation email shortly',
    'Our team will prepare your order for delivery',
    'You’ll receive delivery updates via SMS or email',
    `Pay via ${paymentLabel(method).toLowerCase()} when your order arrives`,
  ];
}

function OrderBody({
  order,
  guestToken,
  whatsapp,
  pickupOutlet,
  hours,
}: {
  order: OrderDetails;
  guestToken: string | null;
  whatsapp: boolean;
  pickupOutlet?: PickupOutlet;
  hours?: StoreHours | null;
}) {
  const guest = Boolean(order.guest || guestToken);
  const [copied, setCopied] = useState(false);
  const pending = order.deliveryChargePending === true;
  const pickup = order.deliveryType === 'pickup';
  const address = order.shippingAddress;
  const phone = address?.phone || order.userPhoneNumber || '';
  const where = [address?.address, address?.city, address?.zipCode].filter(Boolean).join(', ');

  const copyLink = async () => {
    const link = guestToken ? siteUrl(`/order-confirmation/${order.id}#t=${guestToken}`) : null;
    if (!link) return;
    await Clipboard.setStringAsync(link);
    setCopied(true);
  };

  return (
    <>
      <View style={styles.head}>
        <Ring size={56} background={colors.tintGreen}>
          <CircleCheck size={30} color={colors.tintGreenInk} strokeWidth={2} />
        </Ring>
        <Text style={type.hero} accessibilityRole="header">
          Order confirmed!
        </Text>
        <Text style={[type.body, styles.soft]}>Thank you for your order · Order #{order.id}</Text>
      </View>
      {whatsapp && order.status === 'pending' && !order.paymentStatus ? (
        <Notice tone="info">
          <Text style={styles.noticeText}>
            We’ll send you a WhatsApp message to confirm your order. Tap <Text style={styles.bold}>Confirm</Text> and we’ll get it ready.
          </Text>
        </Notice>
      ) : null}
      <View style={styles.card}>
        <Text style={type.cardTitle} accessibilityRole="header">
          Order items
        </Text>
        {order.items.map((item, index) => (
          <View key={`${item.id ?? item.name}-${index}`} style={styles.line}>
            <ProductImage name={item.name} image={item.image} index={index} points={44} iconSize={22} style={styles.thumb} />
            <View style={styles.grow}>
              <Text style={[type.small, styles.bold]}>{item.name}</Text>
              <Text style={[type.small, styles.muted]}>× {item.quantity}</Text>
            </View>
            <Text style={type.label}>{item.price != null ? formatCurrency(lineTotal(item.price, item.quantity)) : ''}</Text>
          </View>
        ))}
      </View>
      <View style={styles.card}>
        <Text style={type.cardTitle} accessibilityRole="header">
          {pickup ? 'Pickup from shop' : 'Shipping address'}
        </Text>
        {pickup ? <PickupDetails pickup={pickupOutlet} hours={hours} /> : null}
        {address ? (
          <>
            <Text style={type.body}>{[address.name, phone].filter(Boolean).join(' · ')}</Text>
            {where ? <Text style={[type.body, styles.soft]}>{where}</Text> : null}
          </>
        ) : (
          <Text style={[type.body, styles.soft]}>
            No shipping address was saved with this order. Please contact us if you need to change the delivery details.
          </Text>
        )}
        <Text style={[styles.labelSm, styles.gap]}>
          {order.deliverySlot === NORMAL_DELIVERY_SLOT || order.deliverySlot === PICKUP_SLOT ? 'Delivery' : 'Delivery time slot'}
        </Text>
        <Text style={type.body}>{formatDeliverySlot(order.deliverySlot)}</Text>
        <Text style={[styles.labelSm, styles.gap]}>Payment method</Text>
        <Text style={type.body}>{paymentLabel(order.paymentMethod)}</Text>
        {order.instructions ? (
          <>
            <Text style={[styles.labelSm, styles.gap]}>Your order instructions</Text>
            <Text style={type.body}>{order.instructions}</Text>
          </>
        ) : null}
      </View>
      <View style={styles.card}>
        <Text style={type.cardTitle} accessibilityRole="header">
          Order summary
        </Text>
        <BillRows
          subtotal={order.subtotal}
          delivery={
            pickup && order.deliveryCharges === 0
              ? 'Free (pickup)'
              : pending
                ? 'To be confirmed by the shop'
                : order.deliveryCharges === 0
                  ? 'Free'
                  : formatCurrency(order.deliveryCharges)
          }
          roundingAdjustment={order.roundingAdjustment}
          total={order.total ?? order.subtotal}
          plusDelivery={pending}
          testID="confirmation-bill"
        />
        {pending ? <Notice tone="warning">Delivery charges will be discussed. The shopkeeper will tell you.</Notice> : null}
      </View>
      {guest ? (
        <>
          <View style={styles.card}>
            <Text style={[type.body, styles.soft]}>{KEEP_LINK}</Text>
            <Button
              label="Copy link"
              tone="outline"
              size="lg"
              block
              icon={<Copy size={18} color={colors.navy} strokeWidth={2} />}
              onPress={() => void copyLink()}
              disabled={!guestToken}
            />
            {copied ? (
              <Text style={[type.small, styles.soft]} accessibilityLiveRegion="polite" accessibilityRole="alert">
                Link copied
              </Text>
            ) : null}
          </View>
          <Button label="Continue shopping" size="lg" block onPress={() => router.navigate('/products')} />
        </>
      ) : (
        <View style={styles.buttons}>
          <Button label="View my orders" size="lg" block onPress={() => router.navigate('/account')} />
          <Button label="Continue shopping" tone="outline" size="lg" block onPress={() => router.navigate('/products')} />
        </View>
      )}
      <View style={styles.card}>
        <Text style={type.cardTitle} accessibilityRole="header">
          What happens next?
        </Text>
        {nextSteps(guest, order.paymentMethod).map((step, index) => (
          <View key={step} style={styles.step}>
            <View style={styles.number}>
              <Text style={styles.numberText}>{index + 1}</Text>
            </View>
            <Text style={[type.body, styles.soft, styles.grow]}>{step}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

export function ConfirmationScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const id = String(orderId ?? '');
  const online = useOnline();
  const signedIn = useSessionStatus() === 'signedIn';
  const settings = useSettings().data;
  const whatsapp = Boolean(settings?.whatsappConfirmation);
  // The guest's token for this order, from the secure store (undefined while it is read).
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void getGuestToken(id).then((value) => {
      if (live) setToken(value);
    });
    return () => {
      live = false;
    };
  }, [id]);
  const needsLogin = token === null && !signedIn;
  const order = useOrder(id, token, token !== undefined && !needsLogin);
  const notFound = order.error instanceof ApiError && (order.error.status === 404 || order.error.status === 401);

  return (
    <Screen header={<ScreenHeader title="Order confirmation" />} testID="screen-order-confirmation">
      <ScrollView contentContainerStyle={styles.content}>
        {order.data ? (
          <OrderBody order={order.data} guestToken={token ?? null} whatsapp={whatsapp} pickupOutlet={settings?.pickup} hours={settings?.storeHours} />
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 24, gap: 12 },
  head: { gap: 6 },
  card: { gap: 10, padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
  bold: { ...font(800) },
  noticeText: { ...font(600), fontSize: 14, lineHeight: 20, color: colors.navy },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 44, height: 44, borderRadius: 12 },
  grow: { flex: 1 },
  labelSm: { ...font(800), fontSize: 13, lineHeight: 18, color: colors.inkMuted },
  gap: { marginTop: 8 },
  buttons: { gap: 10 },
  step: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  number: { width: 22, height: 22, borderRadius: 999, backgroundColor: colors.butter, alignItems: 'center', justifyContent: 'center' },
  numberText: { ...font(900), fontSize: 12, color: colors.navy },
  loading: { gap: 12 },
});
