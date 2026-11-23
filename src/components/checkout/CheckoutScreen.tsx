// Checkout (/checkout; SCREENS_AND_FLOWS "Checkout"; designs 13, 14, 14b, 16–19, 50, 50b, 50c, 53; the
// website's app/checkout/client.tsx), in the website's order: Shipping information, Delivery location
// (by distance only), Delivery, Payment method (cash on delivery), Order instructions, Order summary,
// and a bar with the total and Place order. A guest needs no account; a logged-in customer's details
// and saved addresses fill in. Every number is the server's (the quote, asked again before ordering).
// One Place order tap is one order: its Idempotency-Key goes with every retry (src/checkout/placeOrder.ts).
// Online only: offline, Place order waits with the cart's message.
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { RefreshCw, WifiOff } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fetchQuote, removeAddress, saveAddress, type CartQuote, type LatLng, type OrderBody, type SavedAddress } from '@/api/checkout';
import { errorList, serverMessage, userMessage } from '@/api/errors';
import { useOrdering, useSettings } from '@/api/queries';
import { useSessionStatus } from '@/auth/useSession';
import { saveGuestToken } from '@/auth/session';
import { clearCart, orderItem, useCartLines } from '@/cart/cart';
import { checkoutKeys, useAddresses, useCartQuote, useMe } from '@/checkout/hooks';
import { newAttempt, sendAttempt, UNCONFIRMED_MESSAGE, type OrderAttempt } from '@/checkout/placeOrder';
import { ScreenHeader } from '@/components/AppHeader';
import { BillRows, totalText } from '@/components/cart/BillRows';
import { OFFLINE_ORDER_MESSAGE } from '@/components/cart/CartScreen';
import { DeliveryCard, SLOT_REQUIRED } from '@/components/checkout/DeliveryCard';
import { LocationCard, LocationResult } from '@/components/checkout/LocationCard';
import { ShippingCard, type ContactForm, type FieldErrors } from '@/components/checkout/ShippingCard';
import { ProductImage } from '@/components/product/ProductImage';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { RadioRow } from '@/components/ui/Choice';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { mapsAvailable } from '@/config/maps';
import { formatKm } from '@/lib/client/delivery-location';
import { formatCurrency } from '@/lib/currency';
import type { DeliveryOption } from '@/lib/delivery-options';
import { closedMessage, SLOT_MESSAGES } from '@/lib/delivery-slots';
import { GUEST_MESSAGES, validateCustomerContact, validateGuestContact } from '@/lib/guest-checkout';
import { instructionsLength, MAX_ORDER_INSTRUCTIONS, ORDER_INSTRUCTIONS_MESSAGES, parseOrderInstructions } from '@/lib/order-instructions';
import { minimumOrderHint, minimumOrderMessage, minimumOrderShortfall } from '@/lib/minimum-order';
import { lineTotal } from '@/lib/money';
import { useOnline } from '@/offline/network';
import { font } from '@/theme/fonts';
import { colors, shadowCard } from '@/theme/tokens';
import { type } from '@/theme/type';

const PLACE_ORDER = { action: 'place your order' };
const PLACE_GUEST_ORDER = {
  action: 'place your order',
  byStatus: { 429: 'Too many orders from this phone number or network. Please try again later, or call or WhatsApp us to order.' },
};
export const NEEDS_LOCATION = 'Please set your delivery location on the map so we can work out the delivery charge.';
export const CART_CHANGED = 'Some items in your cart have changed. Please review your cart before placing the order.';
export const LOGIN_TO_ORDER = 'Please log in to place your order.';

/** What stops delivery being priced (no pin, urgent not offered…); null when it is, or the shop confirms it. */
export function deliveryProblem(quote: CartQuote | undefined, location: LatLng | null): string | null {
  if (!quote || quote.deliveryCharges !== null || quote.delivery.status === 'to_confirm') return null;
  if (quote.delivery.status === 'needs_location' || (!location && quote.deliveryPricing !== 'flat')) return NEEDS_LOCATION;
  return quote.delivery.message ?? NEEDS_LOCATION;
}

/** The bill's delivery row: "₨61.50 (4.1 km)", "Free", "To be confirmed", or what is missing. */
export function deliveryText(quote: CartQuote | undefined, location: LatLng | null): string {
  if (!quote) return '…';
  if (quote.delivery.status === 'to_confirm') return 'To be confirmed';
  if (quote.deliveryCharges === null) {
    if (quote.delivery.problem === 'urgent_off' || quote.delivery.problem === 'urgent_outside') return 'Not offered';
    return quote.delivery.status === 'unavailable' && location ? 'Not worked out yet' : 'Set your location';
  }
  const km = quote.delivery.distanceKm !== null ? ` (${formatKm(quote.delivery.distanceKm)} km)` : '';
  return `${quote.deliveryCharges === 0 ? 'Free' : formatCurrency(quote.deliveryCharges)}${km}`;
}

/** The contact checks' messages, back on their fields (lib/guest-checkout.ts gives them in form order). */
function fieldErrorsOf(messages: string[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const [field, message] of Object.entries(GUEST_MESSAGES) as [keyof ContactForm, string][]) {
    if (messages.includes(message)) errors[field] = message;
  }
  return errors;
}

const EMPTY_FORM: ContactForm = { name: '', email: '', phone: '', address: '' };

export function CheckoutScreen() {
  const { bottom } = useSafeAreaInsets();
  const online = useOnline();
  const queryClient = useQueryClient();
  const lines = useCartLines();
  const customer = useSessionStatus() === 'signedIn';
  const me = useMe(customer);
  const addresses = useAddresses(customer);
  const settings = useSettings().data;
  const ordering = useOrdering({ pollMs: 60_000 });
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const placed = useRef(false);

  const [form, setForm] = useState<ContactForm>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [savedId, setSavedId] = useState<number | null>(null);
  const [saveThis, setSaveThis] = useState(false);
  const [label, setLabel] = useState('Home');
  const [location, setLocation] = useState<LatLng | null>(null);
  const [place, setPlace] = useState<string | null>(null);
  const [mapFailed, setMapFailed] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [option, setOption] = useState<DeliveryOption>('normal');
  const [pickedSlot, setSlot] = useState('');
  const [slotError, setSlotError] = useState<string | null>(null);
  const [instructions, setInstructions] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [loginRequired, setLoginRequired] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [attempt, setAttempt] = useState<OrderAttempt | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);

  // A logged-in customer's details fill the form once they arrive.
  const [filledFor, setFilledFor] = useState<number | null>(null);
  if (me.data && filledFor !== me.data.id) {
    setFilledFor(me.data.id);
    setForm({ name: me.data.name ?? '', email: me.data.email ?? '', phone: me.data.phone_number ?? '', address: me.data.address ?? '' });
  }

  // An empty cart has nothing to check out (after an order, the confirmation replaces this screen).
  useEffect(() => {
    if (lines.length === 0 && !placed.current) router.replace('/cart');
  }, [lines.length]);

  const showMap = mapsAvailable() && !mapFailed;
  const onMapFailed = useCallback(() => setMapFailed(true), []);
  const mapUnavailable = !showMap;
  const urgentOffered = Boolean(settings?.urgentEnabled);
  const [blockedOutside, setBlockedOutside] = useState(false);
  const chosenOption: DeliveryOption = urgentOffered && !blockedOutside ? option : 'normal';
  const quoteQuery = useCartQuote(lines, { deliveryLocation: location, deliveryOption: chosenOption, noDeliveryPin: mapUnavailable });
  const quote = quoteQuery.data && quoteQuery.data.lines.length === lines.length ? quoteQuery.data : undefined;

  const pricing = quote?.deliveryPricing ?? settings?.deliveryPricing ?? 'flat';
  const byDistance = pricing === 'distance';
  const toConfirm = quote?.delivery.status === 'to_confirm';
  // Urgent delivery is for the delivery area only: outside it the choice goes back to normal.
  const outside = Boolean(toConfirm || quote?.delivery.problem === 'urgent_outside');
  if (outside !== blockedOutside) setBlockedOutside(outside);
  const urgent = chosenOption === 'urgent';
  const slots = ordering.data?.options ?? [];
  const slot = ordering.data && !slots.some((entry) => entry.id === pickedSlot) ? '' : pickedSlot;
  const closed = Boolean(ordering.data && !ordering.data.open);
  const deliveryCharges = quote?.deliveryCharges;
  const unpriced = deliveryCharges === null || (byDistance && deliveryCharges === undefined);
  const minimum = quote?.minimumOrderAmount ?? settings?.minimumOrderAmount ?? 0;
  const shortfall = quote ? minimumOrderShortfall(quote.subtotal, minimum) : 0;
  const subtotal = quote?.subtotal ?? 0;
  const plusDelivery = !quote || quote.deliveryCharges === null || toConfirm;
  const total = quote ? (quote.total ?? quote.subtotal) : 0;
  const instructionsCount = instructionsLength(instructions);
  const tooLong = instructionsCount > MAX_ORDER_INSTRUCTIONS;

  const shop = quote?.storeLocation ?? settings?.storeLocation ?? null;
  const radiusKm = quote?.deliveryMaxKm ?? settings?.deliveryMaxKm ?? null;
  const placesEnabled = Boolean(settings?.placesEnabled);
  const threshold = quote?.freeDeliveryThreshold ?? settings?.freeDeliveryThreshold ?? 0;
  const flatCharge = quote?.deliveryCharge ?? settings?.deliveryCharge ?? null;
  const normalCharge =
    !urgent && quote && quote.deliveryCharges !== null && !toConfirm
      ? quote.deliveryCharges === 0
        ? 'Free'
        : formatCurrency(quote.deliveryCharges)
      : !byDistance && flatCharge != null
        ? formatCurrency(flatCharge)
        : null;
  const urgentChargeValue = quote?.urgentCharge ?? settings?.urgentCharge ?? null;
  const fixedLine =
    !byDistance && flatCharge != null
      ? `A fixed delivery charge of ${formatCurrency(flatCharge)}${threshold > 0 ? `; free on orders of ${formatCurrency(threshold)} or more` : ''}.`
      : null;

  const showTop = (message: string, list: string[] = []) => {
    setError(message);
    setProblems(list);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };

  const change = (field: keyof ContactForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    // Typing the address leaves the saved one.
    if (field === 'address') setSavedId(null);
  };

  const pickAddress = (entry: SavedAddress) => {
    setSavedId(entry.id);
    setForm((current) => ({ ...current, address: entry.address }));
    setFieldErrors((current) => ({ ...current, address: undefined }));
    if (entry.location) setLocation(entry.location);
    setPlace(entry.place);
  };

  const forgetAddress = async (entry: SavedAddress) => {
    try {
      await removeAddress(entry.id);
    } catch {
      // Already gone (404) or not now: the list is asked again either way.
    }
    if (savedId === entry.id) setSavedId(null);
    void queryClient.invalidateQueries({ queryKey: checkoutKeys.addresses() });
  };

  /** Sends the attempt (a new tap's, or the same one again after an unknown result). */
  const send = async (current: OrderAttempt) => {
    setSubmitting(true);
    setUnconfirmed(false);
    const result = await sendAttempt(current);
    if (result.kind === 'placed') {
      placed.current = true;
      if (result.guestToken) await saveGuestToken(result.orderId, result.guestToken);
      // "Save this address to my account": after the order, and never in its way.
      if (current.customer && saveThis && savedId === null && (addresses.data?.length ?? 0) < 5) {
        await saveAddress({ label: label.trim() || 'Home', address: form.address, place, location }).catch(() => null);
      }
      clearCart();
      setAttempt(null);
      setSubmitting(false);
      router.replace(`/order-confirmation/${result.orderId}`);
      return;
    }
    setSubmitting(false);
    if (result.kind === 'unknown') {
      setUnconfirmed(true);
      return;
    }
    // A refusal or a server error: the attempt is over (no order was made); a new tap makes a new key.
    setAttempt(null);
    const failure = result.error;
    if (failure.code === 'store_closed' || failure.code === 'slot_unavailable') {
      showTop(serverMessage(failure) ?? SLOT_MESSAGES.unavailable);
      if (failure.code === 'slot_unavailable') setSlot('');
      void ordering.refetch();
      return;
    }
    const list = failure.status === 422 ? errorList(failure) : [];
    if (list.length > 1) showTop('Your order could not be placed:', list);
    else showTop(userMessage(failure, current.customer ? PLACE_ORDER : PLACE_GUEST_ORDER));
    setLoginRequired(failure.status === 401);
    void quoteQuery.refetch();
  };

  const placeOrder = async () => {
    if (attempt) {
      await send(attempt);
      return;
    }
    setError(null);
    setProblems([]);
    setLoginRequired(false);
    setLocationError(null);
    setSlotError(null);
    const contact = (customer ? validateCustomerContact(form) : validateGuestContact(form)).errors;
    const fields = fieldErrorsOf(contact);
    setFieldErrors(fields);
    const missingSlot = urgent && !slot;
    if (missingSlot) setSlotError(SLOT_REQUIRED);
    if (contact.length > 0 || missingSlot || tooLong) {
      scroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    // Without a map there may be no pin: the order then goes without one, for the shop to price.
    if (byDistance && !location && !mapUnavailable) {
      setLocationError(NEEDS_LOCATION);
      return;
    }
    const note = parseOrderInstructions(instructions);
    if (note.error) return;
    setSubmitting(true);
    try {
      // The shop open today and the chosen time still on offer, asked again just before ordering.
      const now = (await ordering.refetch()).data;
      if (now && !now.open) {
        showTop(closedMessage(now));
        return;
      }
      if (urgent && now && !now.options.some((entry) => entry.id === slot)) {
        setSlot('');
        showTop(SLOT_MESSAGES.unavailable);
        return;
      }
      // Prices and stock checked once more: the order sends exactly what this quote says.
      const options = { deliveryLocation: location, deliveryOption: chosenOption, noDeliveryPin: mapUnavailable };
      const latest = await fetchQuote(lines, options);
      if (!latest.ok) {
        showTop(
          CART_CHANGED,
          latest.lines.flatMap((line) => line.problems),
        );
        return;
      }
      if (minimumOrderShortfall(latest.subtotal, latest.minimumOrderAmount) > 0) {
        showTop(minimumOrderMessage(latest.minimumOrderAmount ?? 0, latest.subtotal));
        return;
      }
      const notDelivered = deliveryProblem(latest, location);
      if (notDelivered) {
        showTop(notDelivered);
        return;
      }
      const contactOk = (customer ? validateCustomerContact(form) : validateGuestContact(form)).contact;
      const pin: Partial<OrderBody> =
        latest.deliveryPricing !== 'flat' && location
          ? { deliveryLocation: location, ...(place && { deliveryPlace: place }) }
          : latest.deliveryPricing !== 'flat' && mapUnavailable
            ? { noDeliveryPin: true }
            : {};
      const body: OrderBody = {
        ...(!customer && { guest: true as const }),
        items: lines.map(orderItem),
        shippingAddress: {
          name: contactOk?.name ?? form.name.trim(),
          email: contactOk?.email ?? '',
          phone: contactOk?.phone ?? form.phone,
          address: contactOk?.address ?? form.address.trim(),
        },
        paymentMethod: 'cod',
        deliveryOption: chosenOption,
        ...(urgent && { deliverySlot: slot }),
        ...pin,
        ...(note.instructions && { instructions: note.instructions }),
        subtotal: latest.subtotal,
        deliveryCharges: latest.deliveryCharges,
        total: latest.total,
      };
      const next = newAttempt(body, customer);
      setAttempt(next);
      await send(next);
    } catch (failure) {
      showTop(userMessage(failure, PLACE_ORDER));
    } finally {
      setSubmitting(false);
    }
  };

  const disabled = !online || submitting || closed || unpriced || shortfall > 0 || (urgent && slots.length === 0);

  return (
    <Screen header={<ScreenHeader title="Checkout" back />} testID="screen-checkout">
      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {error ? (
          <Notice tone="error">
            <Text style={styles.noticeText}>{error}</Text>
            {problems.map((problem) => (
              <Text key={problem} style={styles.noticeText}>
                {`• ${problem}`}
              </Text>
            ))}
            {problems.length > 0 && error === CART_CHANGED ? (
              <Text style={[styles.noticeText, styles.link]} accessibilityRole="link" onPress={() => router.navigate('/cart')}>
                Review your cart
              </Text>
            ) : null}
          </Notice>
        ) : null}
        {closed && ordering.data ? (
          <Notice tone="warning" title="The shop is closed today">
            {closedMessage(ordering.data)}
          </Notice>
        ) : null}
        <ShippingCard
          guest={!customer}
          form={form}
          errors={fieldErrors}
          onChange={change}
          addresses={customer ? (addresses.data ?? []) : []}
          savedId={savedId}
          onPick={pickAddress}
          onRemove={(entry) => void forgetAddress(entry)}
          saveThis={saveThis}
          onSaveThis={setSaveThis}
          label={label}
          onLabel={setLabel}
        />
        {byDistance ? (
          <LocationCard
            shop={shop}
            radiusKm={radiusKm}
            placesEnabled={placesEnabled}
            location={location}
            onPin={(point, picked) => {
              setLocation(point);
              setPlace(picked ?? null);
              setLocationError(null);
            }}
            showMap={showMap}
            onMapFailed={onMapFailed}
            error={locationError}
            result={
              <LocationResult
                charge={quote && !toConfirm ? quote.deliveryCharges : null}
                distanceKm={quote?.delivery.distanceKm ?? null}
                toConfirm={Boolean(toConfirm)}
                problem={quote && location ? deliveryProblem(quote, location) : null}
              />
            }
          />
        ) : null}
        <DeliveryCard
          option={chosenOption}
          onOption={(next) => {
            setOption(next);
            setSlotError(null);
          }}
          urgentOffered={urgentOffered}
          urgentBlocked={outside}
          normalCharge={normalCharge}
          urgentCharge={urgentChargeValue != null ? formatCurrency(urgentChargeValue) : null}
          fixedLine={fixedLine}
          slots={slots}
          slotsLoading={ordering.isPending && online}
          slot={slot}
          onSlot={(id) => {
            setSlot(id);
            setSlotError(null);
          }}
          slotError={slotError}
        />
        <View style={styles.card}>
          <Text style={type.cardTitle} accessibilityRole="header">
            Payment method
          </Text>
          <RadioRow label="Cash on delivery (COD)" hint="Pay when your order is delivered" selected onPress={() => {}} />
        </View>
        <View style={styles.card}>
          <TextField
            label="Order instructions (optional)"
            value={instructions}
            onChangeText={setInstructions}
            placeholder="For example: call before coming"
            multiline
            counter={`${instructionsCount} / ${MAX_ORDER_INSTRUCTIONS}`}
            counterError={tooLong}
            error={tooLong ? ORDER_INSTRUCTIONS_MESSAGES.tooLong : null}
            testID="order-instructions"
          />
        </View>
        {shortfall > 0 ? (
          <Notice tone="warning" title={`Minimum order ${formatCurrency(minimum)}`}>
            {minimumOrderHint(minimum, subtotal)}
          </Notice>
        ) : null}
        <View style={styles.card} testID="checkout-summary">
          <Text style={type.cardTitle} accessibilityRole="header">
            Order summary
          </Text>
          {lines.map((line, index) => {
            const price = quote?.lines[index]?.unitPrice ?? Number(line.price ?? 0);
            return (
              <View key={`${line.product_id ?? line.id}-${index}`} style={styles.line}>
                <ProductImage name={line.name ?? ''} image={line.image} index={index} points={44} iconSize={22} style={styles.thumb} />
                <View style={styles.grow}>
                  <Text style={[type.small, styles.lineName]}>{line.name}</Text>
                  <Text style={[type.small, styles.muted]}>× {line.quantity}</Text>
                </View>
                <Text style={type.label}>{formatCurrency(lineTotal(price, line.quantity))}</Text>
              </View>
            );
          })}
          {quote ? (
            <BillRows
              subtotal={quote.subtotal}
              delivery={deliveryText(quote, location)}
              roundingAdjustment={quote.roundingAdjustment}
              total={total}
              plusDelivery={plusDelivery}
              testID="checkout-bill"
            />
          ) : online ? (
            <Text style={[type.small, styles.muted]} accessibilityLiveRegion="polite">
              Checking prices and stock…
            </Text>
          ) : null}
        </View>
      </ScrollView>
      <View style={[styles.sticky, { paddingBottom: Math.max(bottom, 12) }]}>
        {!online ? (
          <>
            <View style={styles.row}>
              <WifiOff size={18} color={colors.navy} strokeWidth={2} />
              <Text style={[type.small, styles.bold, styles.grow]}>{OFFLINE_ORDER_MESSAGE}</Text>
            </View>
            <View style={styles.row}>
              <Button
                label="Try again"
                tone="navy"
                size="lg"
                icon={<RefreshCw size={18} color={colors.surface} strokeWidth={2} />}
                onPress={() => {
                  void quoteQuery.refetch();
                  void ordering.refetch();
                }}
              />
              <Button label="Place order" size="lg" disabled style={styles.grow} />
            </View>
          </>
        ) : unconfirmed && attempt ? (
          <>
            <Notice tone="warning">{UNCONFIRMED_MESSAGE}</Notice>
            <View style={styles.row}>
              {customer ? <Button label="My orders" tone="outline" size="lg" style={styles.grow} onPress={() => router.navigate('/account')} /> : null}
              <Button label="Try again" size="lg" style={styles.grow} busy={submitting} onPress={() => void send(attempt)} testID="try-again" />
            </View>
          </>
        ) : loginRequired ? (
          <>
            <Notice tone="error">{LOGIN_TO_ORDER}</Notice>
            <Button label="Log in" tone="navy" size="lg" block onPress={() => router.navigate('/account')} />
          </>
        ) : (
          <>
            <View style={styles.totalRow}>
              <Text style={[type.small, styles.soft]}>Total</Text>
              <Text style={type.total}>{quote ? totalText(total, plusDelivery) : '…'}</Text>
            </View>
            <Button
              label={submitting ? 'Placing order...' : 'Place order'}
              size="xl"
              block
              busy={submitting}
              disabled={disabled}
              onPress={() => void placeOrder()}
              testID="place-order"
            />
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 24, gap: 12 },
  card: { gap: 12, padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  noticeText: { ...font(600), fontSize: 14, lineHeight: 20, color: colors.navy },
  link: { ...font(800), color: colors.cobalt, textDecorationLine: 'underline' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 44, height: 44, borderRadius: 12 },
  lineName: { ...font(800) },
  grow: { flex: 1 },
  muted: { color: colors.inkMuted },
  soft: { color: colors.inkSoft },
  bold: { ...font(700), color: colors.navy },
  sticky: { gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
});
