// One order, as the website's order page shows it (app/order-confirmation/[orderId]/client.tsx), in two
// modes:
// - confirmation (designs 21 and 21b): "Order confirmed!", the status pill, the WhatsApp note while the
//   shop confirms orders that way, and for a guest Copy link;
// - details (design 23, from My orders): "Thank you for your order", "Order #121 · 2 Jan 2026" and the
//   status pill.
// Then "Your parcel" once the courier has it, the items, the address (or the pickup outlet) with the
// delivery and payment, the instructions, the server's bill, the buttons ("Track your order" on delivery orders: the
// website's /track page in the in-app browser) and what happens next.
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import CircleX from 'lucide-react-native/icons/circle-x';
import Clock from 'lucide-react-native/icons/clock';
import Copy from 'lucide-react-native/icons/copy';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { announce } from '@/a11y/announce';
import type { OrderDetails, PickupOutlet, Shipment } from '@/api/checkout';
import { BillRows } from '@/components/cart/BillRows';
import { PickupDetails } from '@/components/checkout/DeliveryChoice';
import { ProductImage } from '@/components/product/ProductImage';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Ring } from '@/components/ui/States';
import { Pill } from '@/components/ui/Tag';
import { formatCurrency } from '@/lib/currency';
import { formatDeliverySlot } from '@/lib/delivery-slots';
import { NORMAL_DELIVERY_SLOT, PICKUP_SLOT } from '@/lib/delivery-type';
import { lineTotal } from '@/lib/money';
import type { StoreHours } from '@/lib/store-hours';
import { trackHref } from '@/lib/tracking-stages';
import { openSitePage, siteUrl } from '@/navigation/links';
import { formatOrderDay, formatOrderTime, paymentMethodLabel, paymentPill, statusPill, wasReleased } from '@/orders/format';
import { requestStart } from '@/payments/start';
import { font } from '@/theme/fonts';
import { colors, shadowCard } from '@/theme/tokens';
import { type } from '@/theme/type';

export const KEEP_LINK = 'Keep this page’s link to check your order later.';
/** Said on each copy (src/a11y), and shown under the button. */
export const TRACKING_COPIED = 'Consignment number copied';
export const LINK_COPIED = 'Link copied';

/** The four steps after an order (the website's lib/order-next-steps.ts; the guest's first one is about the link). */
export function nextSteps(order: { guest?: boolean; deliveryType?: string; paymentMethod?: string; paymentStatus?: string | null }): string[] {
  const pickup = order.deliveryType === 'pickup';
  return [
    order.guest ? 'Keep this page’s link: it is how you can see your order again' : 'You will receive a confirmation email shortly',
    pickup ? 'Our team will prepare your order for pickup' : 'Our team will prepare your order for delivery',
    pickup ? 'We will call you when it is ready to collect from the shop' : 'You’ll receive delivery updates via SMS or email',
    order.paymentStatus === 'paid'
      ? `Your payment was received online: nothing to pay ${pickup ? 'when you collect it' : 'on delivery'}`
      : order.paymentStatus
        ? 'Pay online to confirm the order'
        : pickup
          ? 'Pay at the shop when you collect your order'
          : `Pay via ${paymentMethodLabel(order.paymentMethod || 'cod').toLowerCase()} when your order arrives`,
  ];
}

/** The website's tracking page for this parcel (or the page itself, to type a number), in the in-app browser. */
export const openTracking = (trackingNumber?: string | null) => void openSitePage(trackHref(trackingNumber));

/** "Your parcel": the courier, the consignment number (with Copy), its events, and Track your parcel. */
export function ParcelCard({ shipment }: { shipment: Shipment }) {
  const [copied, setCopied] = useState(false);
  const latest = shipment.events.length - 1;
  return (
    <View style={styles.card} testID="parcel">
      <Text style={styles.cardTitle} accessibilityRole="header">
        Your parcel
      </Text>
      <Text style={[type.body, styles.soft]}>
        Sent with <Text style={styles.ink}>{shipment.courier}</Text>. Consignment number <Text style={styles.ink}>{shipment.trackingNumber}</Text>.{' '}
        <Text
          style={styles.link}
          accessibilityRole="button"
          accessibilityLabel="Copy the consignment number"
          suppressHighlighting
          onPress={() => {
            void Clipboard.setStringAsync(shipment.trackingNumber).then(() => {
              setCopied(true);
              announce(TRACKING_COPIED);
            });
          }}
        >
          Copy
        </Text>
      </Text>
      {copied ? (
        <Text style={[type.small, styles.soft]} accessibilityRole="alert">
          {TRACKING_COPIED}
        </Text>
      ) : null}
      {shipment.events.length > 0 ? (
        <View style={styles.events} accessibilityLabel="Parcel tracking">
          {shipment.events.map((event, index) => (
            <View key={`${event.status}-${index}`} style={styles.event}>
              <View style={[styles.dot, { backgroundColor: index === latest ? colors.navy : colors.inkMuted }]} />
              <Text style={[type.label, styles.grow]}>{event.status}</Text>
              {event.at ? <Text style={[type.small, styles.muted]}>{formatOrderTime(event.at)}</Text> : null}
            </View>
          ))}
        </View>
      ) : shipment.status ? (
        <Text style={type.label}>{shipment.status}</Text>
      ) : null}
      <Text style={[styles.link, styles.start]} accessibilityRole="link" onPress={() => openTracking(shipment.trackingNumber)} suppressHighlighting>
        Track your parcel
      </Text>
    </View>
  );
}

export function OrderView({
  order,
  mode,
  guestToken = null,
  whatsapp = false,
  pickupOutlet,
  hours,
}: {
  order: OrderDetails;
  mode: 'confirmation' | 'details';
  guestToken?: string | null;
  whatsapp?: boolean;
  pickupOutlet?: PickupOutlet;
  hours?: StoreHours | null;
}) {
  const guest = Boolean(order.guest || guestToken);
  const [copied, setCopied] = useState(false);
  const pending = order.deliveryChargePending === true;
  const pickup = order.deliveryType === 'pickup';
  const address = order.shippingAddress;
  // As the website's card: the address for a delivery only ("address, city zip"); a guest order's phone and
  // email from the address, a customer's phone from the account (the email line only when there is one).
  const where = pickup
    ? ''
    : `${address?.address ?? ''}${address?.city ? `, ${address.city}` : ''}${address?.zipCode ? ` ${address.zipCode}` : ''}`.replace(/^, /, '');
  const phone = order.guest ? address?.phone : order.userPhoneNumber;
  const pill = statusPill(order.status, order.paymentStatus);
  const payment = paymentPill(order.paymentStatus);
  const unpaid = order.paymentStatus === 'pending_payment';
  const released = wasReleased(order.paymentStatus);
  const heading = released ? 'Order cancelled' : unpaid ? 'Order awaiting payment' : mode === 'details' ? 'Thank you for your order' : 'Order confirmed!';
  const statusName = `Order status: ${pill.label}`;

  const copyLink = async () => {
    const link = guestToken ? siteUrl(`/order-confirmation/${order.id}#t=${guestToken}`) : null;
    if (!link) return;
    await Clipboard.setStringAsync(link);
    setCopied(true);
    announce(LINK_COPIED);
  };

  return (
    <>
      <View style={styles.head}>
        {released ? (
          <Ring size={56} background={colors.tintRose}>
            <CircleX size={30} color={colors.sale} strokeWidth={2} />
          </Ring>
        ) : unpaid ? (
          <Ring size={56} background={colors.tintAmber}>
            <Clock size={30} color={colors.tintAmberInk} strokeWidth={2} />
          </Ring>
        ) : (
          <Ring size={56} background={colors.tintGreen}>
            <CircleCheck size={30} color={colors.tintGreenInk} strokeWidth={2} />
          </Ring>
        )}
        <Text style={type.hero} accessibilityRole="header">
          {heading}
        </Text>
        <Text style={[type.body, styles.soft]}>
          {mode === 'details' || released || unpaid
            ? [`Order #${order.id}`, order.createdAt ? formatOrderDay(order.createdAt) : null].filter(Boolean).join(' · ')
            : `Thank you for your order · Order #${order.id}`}
        </Text>
        <View style={styles.pills}>
          <Pill label={pill.label} tone={pill.tone} name={statusName} />
          {payment ? <Pill label={payment.label} tone={payment.tone} name={`Payment: ${payment.label}`} /> : null}
        </View>
        {released ? <Text style={[type.body, styles.soft]}>It was not paid online in time, so nothing was charged.</Text> : null}
        {unpaid ? (
          <>
            <Text style={[type.body, styles.soft]}>Pay online to confirm it: the order is held for you for a short while.</Text>
            <Button
              label={`Pay ${formatCurrency(order.total ?? order.subtotal)} now`}
              size="lg"
              block
              onPress={() => {
                requestStart(order.id);
                router.push(`/payment/${order.id}`);
              }}
              testID="pay-now"
            />
          </>
        ) : null}
      </View>
      {mode === 'confirmation' && whatsapp && order.status === 'pending' && !order.paymentStatus ? (
        <Notice tone="info">
          <Text style={styles.noticeText}>
            We’ll send you a WhatsApp message to confirm your order. Tap <Text style={styles.bold}>Confirm</Text> and we’ll get it ready.
          </Text>
        </Notice>
      ) : null}
      {order.shipment ? <ParcelCard shipment={order.shipment} /> : null}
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
          <View testID="order-address">
            {address.name ? <Text style={[type.body, styles.bold]}>{address.name}</Text> : null}
            {where ? <Text style={[type.body, styles.soft]}>{where}</Text> : null}
            {phone ? <Text style={[type.body, styles.soft]}>Phone: {phone}</Text> : null}
            {address.email ? <Text style={[type.body, styles.soft]}>Email: {address.email}</Text> : null}
          </View>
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
        <Text style={type.body}>{paymentMethodLabel(order.paymentMethod)}</Text>
      </View>
      {order.instructions ? (
        <View style={styles.card} testID="order-instructions">
          <Text style={type.cardTitle} accessibilityRole="header">
            Your order instructions
          </Text>
          <Text style={[type.body, styles.soft]}>{order.instructions}</Text>
        </View>
      ) : null}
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
            <Text style={[type.small, styles.soft]} accessibilityRole="alert">
              {LINK_COPIED}
            </Text>
          ) : null}
        </View>
      ) : null}
      <View style={styles.buttons}>
        {guest ? null : <Button label="View my orders" size="lg" block onPress={() => router.navigate('/orders')} />}
        <Button label="Continue shopping" tone={guest ? 'solid' : 'outline'} size="lg" block onPress={() => router.navigate('/products')} />
        {pickup ? null : <Button label="Track your order" tone="outline" size="lg" block onPress={() => openTracking(order.shipment?.trackingNumber)} />}
      </View>
      {released ? null : (
        <View style={styles.card}>
          <Text style={type.cardTitle} accessibilityRole="header">
            What happens next?
          </Text>
          {nextSteps({ ...order, guest }).map((step, index) => (
            <View key={step} style={styles.step}>
              <View style={styles.number}>
                <Text style={styles.numberText}>{index + 1}</Text>
              </View>
              <Text style={[type.body, styles.soft, styles.grow]}>{step}</Text>
            </View>
          ))}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  head: { gap: 6 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  card: { gap: 10, padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  cardTitle: { ...type.cardTitle, ...font(900) },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
  ink: { ...font(800), color: colors.navy },
  bold: { ...font(800) },
  link: { ...font(800), fontSize: 15, lineHeight: 22, color: colors.cobalt, textDecorationLine: 'underline' },
  start: { alignSelf: 'flex-start' },
  noticeText: { ...font(600), fontSize: 14, lineHeight: 20, color: colors.navy },
  events: { gap: 8 },
  event: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 10, height: 10, borderRadius: 999 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 44, height: 44, borderRadius: 12 },
  grow: { flex: 1 },
  labelSm: { ...font(800), fontSize: 13, lineHeight: 18, color: colors.inkMuted },
  gap: { marginTop: 8 },
  buttons: { gap: 10 },
  step: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  number: { width: 22, height: 22, borderRadius: 999, backgroundColor: colors.butter, alignItems: 'center', justifyContent: 'center' },
  numberText: { ...font(900), fontSize: 12, color: colors.navy },
});
