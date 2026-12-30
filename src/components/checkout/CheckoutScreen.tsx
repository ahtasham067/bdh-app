// Checkout (/checkout; SCREENS_AND_FLOWS "Checkout"; the website's app/checkout/client.tsx since courier
// delivery; designs 13, 14, 14b, 19, 50, 50c, 53 for the look): Your details, Delivery or pickup
// (Delivery by courier to a city of the list and the address, or Pickup from shop, free), Payment
// method (cash on delivery, or PayFast's ways while the shop offers them: the order is placed unpaid, then
// the Payment screen opens PayFast's page), Order instructions, Order summary, and a bar with the total and Place
// order. A guest needs no account; a logged-in customer's details and saved addresses fill in. Every
// number is the server's (the quote, asked again before ordering). One Place order tap is one order: its
// Idempotency-Key goes with every retry (src/checkout/placeOrder.ts). Online only: offline, Place order
// waits with the cart's message.
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import WifiOff from 'lucide-react-native/icons/wifi-off';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { joinSpoken } from '@/a11y/announce';
import { fetchQuote, removeAddress, saveAddress, setAddressCity, type CartQuote, type OrderBody, type SavedAddress } from '@/api/checkout';
import { errorList, serverMessage, userMessage } from '@/api/errors';
import { queryKeys, useOrdering, useSettings } from '@/api/queries';
import { loginHref } from '@/auth/redirect';
import { saveGuestToken } from '@/auth/session';
import { syncPush } from '@/push/register';
import { markExplainerDue } from '@/push/settings';
import { useSessionStatus } from '@/auth/useSession';
import { clearCart, lineTitle, orderItem, useCartLines, type CartLine } from '@/cart/cart';
import { forgetGuestDetails, readGuestDetails, saveGuestDetails, type GuestDetails } from '@/checkout/guestDetails';
import { checkoutKeys, useAddresses, useCartQuote, useCities, useMe } from '@/checkout/hooks';
import { newAttempt, sendAttempt, UNCONFIRMED_MESSAGE, type OrderAttempt } from '@/checkout/placeOrder';
import { ScreenHeader } from '@/components/AppHeader';
import { BillRows, totalText } from '@/components/cart/BillRows';
import { OFFLINE_ORDER_MESSAGE } from '@/components/cart/CartScreen';
import { DeliveryChoice } from '@/components/checkout/DeliveryChoice';
import { DeliveryFields, DetailsCard, type ContactForm, type FieldErrors } from '@/components/checkout/ShippingCard';
import { ProductImage } from '@/components/product/ProductImage';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { RadioRow } from '@/components/ui/Choice';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { formatCurrency } from '@/lib/currency';
import { CITY_MESSAGES, listedCity, type DeliveryCity } from '@/lib/delivery-cities';
import { closedMessage } from '@/lib/delivery-slots';
import type { DeliveryType } from '@/lib/delivery-type';
import { GUEST_MESSAGES, validateCustomerContact, validateGuestContact } from '@/lib/guest-checkout';
import { minimumOrderHint, minimumOrderMessage, minimumOrderShortfall } from '@/lib/minimum-order';
import { lineTotal } from '@/lib/money';
import { instructionsLength, MAX_ORDER_INSTRUCTIONS, ORDER_INSTRUCTIONS_MESSAGES, parseOrderInstructions } from '@/lib/order-instructions';
import { COD, DEFAULT_PAYMENT_TIMEOUT_MINUTES, isOnlineMethod, type OnlineMethodValue } from '@/lib/payments';
import { openExternal, openSitePage, SITE_PAGES } from '@/navigation/links';
import { STORE_CONTACT } from '@/lib/store-contact';
import { useOnline } from '@/offline/network';
import { orderKeys } from '@/orders/hooks';
import { useOnlineMethods } from '@/payments/methods';
import { rememberPayment } from '@/payments/pending';
import { requestStart } from '@/payments/start';
import { font } from '@/theme/fonts';
import { colors, shadowCard } from '@/theme/tokens';
import { type } from '@/theme/type';
import { useUpdateState } from '@/update/appConfig';

type PaymentChoice = typeof COD | OnlineMethodValue;

const PLACE_ORDER = { action: 'place your order' };
const PLACE_GUEST_ORDER = {
  action: 'place your order',
  byStatus: { 429: 'Too many orders from this phone number or network. Please try again later, or call or WhatsApp us to order.' },
};
export const CART_CHANGED = 'Some items in your cart have changed. Please review your cart before placing the order.';
export const UPDATE_TO_ORDER = 'Please update the app to place an order.';
const LOGIN_TO_ORDER = 'Please log in to place your order.';

/** The bill's delivery row: "Free" for pickup, "…" before the quote, "Choose your city", "Free" or the charge. */
export function deliveryText(pickup: boolean, charges: number | null | undefined): string {
  if (pickup) return 'Free';
  if (charges === undefined) return '…';
  if (charges === null) return 'Choose your city';
  return charges === 0 ? 'Free' : formatCurrency(charges);
}

/** The contact checks' messages, back on their fields (lib/guest-checkout.ts gives them in form order). */
function fieldErrorsOf(messages: string[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const [field, message] of Object.entries(GUEST_MESSAGES) as [keyof ContactForm, string][]) {
    if (messages.includes(message)) errors[field] = message;
  }
  if (messages.includes(CITY_MESSAGES.unavailable)) errors.city = CITY_MESSAGES.unavailable;
  return errors;
}

const EMPTY_FORM: ContactForm = { name: '', email: '', phone: '', address: '', city: '' };

export function CheckoutScreen() {
  const { bottom } = useSafeAreaInsets();
  const online = useOnline();
  const queryClient = useQueryClient();
  const lines = useCartLines();
  const status = useSessionStatus();
  const customer = status === 'signedIn';
  const me = useMe(customer);
  const addresses = useAddresses(customer);
  const settings = useSettings().data;
  const ordering = useOrdering({ pollMs: 60_000 });
  const citiesQuery = useCities();
  // Below the minimum version (design 55): no ordering from this build, browsing and My orders still work.
  const update = useUpdateState();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const placed = useRef(false);

  const [form, setForm] = useState<ContactForm>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [chosenType, setChosenType] = useState<DeliveryType>('delivery');
  const [savedId, setSavedId] = useState<number | null>(null);
  const [savedCity, setSavedCity] = useState<string | null>(null);
  const [saveThis, setSaveThis] = useState(false);
  const [label, setLabel] = useState('Home');
  const [chosenPayment, setChosenPayment] = useState<PaymentChoice>(COD);
  const [instructions, setInstructions] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [loginRequired, setLoginRequired] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [attempt, setAttempt] = useState<OrderAttempt | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);

  // Whether the form holds a guest's remembered details, and whether anyone has typed (or cleared) yet.
  const [guestSaved, setGuestSaved] = useState(false);
  const touched = useRef(false);

  // A logged-in customer's details fill the form once they arrive.
  const [filledFor, setFilledFor] = useState<number | null>(null);
  if (me.data && filledFor !== me.data.id) {
    setFilledFor(me.data.id);
    setGuestSaved(false);
    setForm({ name: me.data.name ?? '', email: me.data.email ?? '', phone: me.data.phone_number ?? '', address: me.data.address ?? '', city: '' });
  }

  // A guest's details from their last order on this phone (src/checkout/guestDetails.ts), once the session
  // is known to be none, and never on a screen a customer's details have filled (a session that dies
  // here keeps the customer's own). The read is async: it fills the form only if nothing has been typed
  // (or cleared) yet, and "Not you? Clear saved details" shows only when it did.
  useEffect(() => {
    if (status !== 'signedOut' || filledFor !== null) return;
    let live = true;
    void readGuestDetails().then((saved) => {
      if (!live || !saved || touched.current) return;
      setForm({ name: saved.name, email: saved.email, phone: saved.phone, address: saved.address, city: saved.city });
      setGuestSaved(true);
    });
    return () => {
      live = false;
    };
  }, [status, filledFor]);
  const clearSaved = () => {
    touched.current = true;
    void forgetGuestDetails();
    setGuestSaved(false);
    setForm(EMPTY_FORM);
    setFieldErrors({});
  };
  // What a guest's order remembers once it is placed: the form as it was sent, address and city kept for a
  // pickup too (as the website), not the order body.
  const attemptDetails = useRef<GuestDetails | null>(null);
  // The cart an online order was placed with, given back if the order isn't paid.
  const attemptLines = useRef<CartLine[]>([]);

  // An empty cart has nothing to check out (after an order, the confirmation replaces this screen).
  useEffect(() => {
    if (lines.length === 0 && !placed.current) router.replace('/cart');
  }, [lines.length]);

  // The courier's cities. None (or none could be loaded): delivery isn't available, pickup only.
  const cityNames = citiesQuery.data ?? [];
  const cityList: DeliveryCity[] = cityNames.map((name) => ({ name, id: null }));
  const citiesLoaded = citiesQuery.isSuccess || citiesQuery.isError;
  const deliveryAvailable = !(citiesLoaded && cityNames.length === 0);
  const deliveryType: DeliveryType = deliveryAvailable ? chosenType : 'pickup';
  const pickup = deliveryType === 'pickup';
  // The city as the list names it; a delivery is priced only once there is one.
  const city = listedCity(form.city, cityList)?.name ?? '';
  const staleCity = citiesLoaded && !city && form.city.trim() ? form.city.trim() : null;
  const savedNeedsCity = savedId !== null && citiesLoaded && !listedCity(savedCity, cityList);
  const cityHint = staleCity
    ? `${staleCity} isn't on our delivery list any more: please choose your city again${savedNeedsCity ? ' and we will save it with your address' : ''}.`
    : savedNeedsCity && !city
      ? 'This saved address has no city yet: choose it here and we will save it with your address.'
      : null;

  const quoteQuery = useCartQuote(lines, { deliveryType, city: pickup ? null : city || null });
  const quote: CartQuote | undefined = quoteQuery.data && quoteQuery.data.lines.length === lines.length ? quoteQuery.data : undefined;
  const deliveryCharges = pickup ? 0 : quote?.deliveryCharges;
  const unpriced = !pickup && (deliveryCharges === null || deliveryCharges === undefined);
  const cityMissing = !pickup && !city;
  const closed = Boolean(ordering.data && !ordering.data.open);
  const minimum = quote?.minimumOrderAmount ?? settings?.minimumOrderAmount ?? 0;
  const subtotal = quote?.subtotal ?? 0;
  const shortfall = quote ? minimumOrderShortfall(subtotal, minimum) : 0;
  const threshold = quote?.freeDeliveryThreshold ?? settings?.freeDeliveryThreshold ?? 0;
  const plusDelivery = !pickup && (deliveryCharges === null || deliveryCharges === undefined);
  const total = quote ? (quote.total ?? quote.subtotal) : 0;
  const deliveryPrice =
    !pickup && quote && quote.deliveryCharges !== null ? (quote.deliveryCharges === 0 ? 'Free' : formatCurrency(quote.deliveryCharges)) : null;
  // The online ways the shop offers now; a choice no longer offered falls back to cash on delivery.
  const onlineMethods = useOnlineMethods();
  const paymentMethod: PaymentChoice = onlineMethods.some((entry) => entry.value === chosenPayment) ? chosenPayment : COD;
  const payingOnline = isOnlineMethod(paymentMethod);
  const instructionsCount = instructionsLength(instructions);
  const tooLong = instructionsCount > MAX_ORDER_INSTRUCTIONS;

  const showTop = (message: string, list: string[] = []) => {
    setError(message);
    setProblems(list);
    scroll.current?.scrollTo({ y: 0, animated: true });
  };

  const change = (field: keyof ContactForm, value: string) => {
    touched.current = true;
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    // Typing the address leaves the saved one.
    if (field === 'address') setSavedId(null);
  };

  const pickAddress = (entry: SavedAddress) => {
    setSavedId(entry.id);
    setSavedCity(entry.city);
    setForm((current) => ({ ...current, address: entry.address, city: entry.city ?? '' }));
    setFieldErrors((current) => ({ ...current, address: undefined, city: undefined }));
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
    // A Try again starts clean: its own answer says what happened.
    setError(null);
    setProblems([]);
    const result = await sendAttempt(current);
    if (result.kind === 'placed') {
      placed.current = true;
      markExplainerDue(); // the notification explainer, on this first order's confirmation
      // My orders shows the new order next time, even within a minute of its last load.
      if (current.customer) void queryClient.invalidateQueries({ queryKey: orderKeys.list() });
      if (result.guestToken) {
        await saveGuestToken(result.orderId, result.guestToken);
        // This phone follows the guest order (when its order updates are on): proven by the token.
        void syncPush('guest-order');
      }
      // The customer's address: saved when asked, or given its city; after the order, never in its way.
      const sentCity = current.body.shippingAddress.city;
      if (current.customer && current.body.deliveryType === 'delivery' && sentCity) {
        if (saveThis && savedId === null && (addresses.data?.length ?? 0) < 5) {
          await saveAddress({ label: label.trim() || 'Home', address: current.body.shippingAddress.address ?? '', city: sentCity }).catch(() => null);
        } else if (savedId !== null && savedNeedsCity) {
          await setAddressCity(savedId, sentCity).catch(() => null);
        }
      }
      if (!current.customer && attemptDetails.current) await saveGuestDetails(attemptDetails.current);
      // To be paid online: the Payment screen starts the payment; the order is remembered until it is settled.
      const payOnline = isOnlineMethod(current.body.paymentMethod);
      if (payOnline) {
        rememberPayment({ orderId: result.orderId, guest: !current.customer, lines: attemptLines.current });
        requestStart(result.orderId);
      }
      clearCart();
      setAttempt(null);
      setSubmitting(false);
      router.replace(payOnline ? `/payment/${result.orderId}` : `/order-confirmation/${result.orderId}`);
      return;
    }
    setSubmitting(false);
    // No answer, or a server error: the order may exist. The attempt and its key are kept (dropped only on
    // a 201 or a final 4xx: NON_FUNCTIONAL "Retry without duplicates"), so Try again either gets the order
    // the server made (it recovers it by the key) or places it once.
    if (result.kind === 'unknown' || result.kind === 'failed') {
      if (result.kind === 'failed') showTop(userMessage(result.error, current.customer ? PLACE_ORDER : PLACE_GUEST_ORDER));
      setUnconfirmed(true);
      return;
    }
    // A refusal: the attempt is over (no order was made); a new tap makes a new key.
    setAttempt(null);
    const failure = result.error;
    if (failure.code === 'store_closed') {
      showTop(serverMessage(failure) ?? userMessage(failure, PLACE_ORDER));
      void ordering.refetch();
      return;
    }
    const list = failure.status === 422 ? errorList(failure) : [];
    if (list.length > 1) showTop('Your order could not be placed:', list);
    else showTop(userMessage(failure, current.customer ? PLACE_ORDER : PLACE_GUEST_ORDER));
    setLoginRequired(failure.status === 401);
    // The shop may have switched online payment off meanwhile: what it offers now is asked again.
    if (isOnlineMethod(current.body.paymentMethod)) {
      void queryClient.invalidateQueries({ queryKey: ['app-config'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.settings() });
    }
    void quoteQuery.refetch();
  };

  const placeOrder = async () => {
    if (update.required) return;
    if (attempt) {
      await send(attempt);
      return;
    }
    setError(null);
    setProblems([]);
    setLoginRequired(false);
    const details = { ...form, city };
    const rules = { pickup, cities: citiesLoaded ? cityList : null };
    const checked = customer ? validateCustomerContact(details, rules) : validateGuestContact(details, rules);
    setFieldErrors(fieldErrorsOf(checked.errors));
    if (checked.errors.length > 0 || !checked.contact || tooLong) {
      scroll.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    const note = parseOrderInstructions(instructions);
    if (note.error) return;
    setSubmitting(true);
    try {
      // The shop open today, asked again just before ordering.
      const now = (await ordering.refetch()).data;
      if (now && !now.open) {
        showTop(closedMessage(now));
        return;
      }
      // Prices, stock and the delivery charge once more: the order sends exactly what this quote says.
      const latest = await fetchQuote(lines, { deliveryType, city: pickup ? null : city });
      if (!latest.ok) {
        showTop(
          CART_CHANGED,
          latest.lines.flatMap((line) => line.problems),
        );
        return;
      }
      if (minimumOrderShortfall(latest.subtotal, latest.minimumOrderAmount) > 0) {
        showTop(minimumOrderMessage(latest.minimumOrderAmount, latest.subtotal));
        return;
      }
      if (latest.deliveryCharges === null) {
        showTop(latest.delivery.message ?? CITY_MESSAGES.required);
        return;
      }
      const contact = checked.contact;
      const body: OrderBody = {
        ...(!customer && { guest: true as const }),
        items: lines.map(orderItem),
        shippingAddress: {
          name: contact.name,
          email: contact.email ?? '',
          phone: contact.phone,
          ...(!pickup && { address: contact.address ?? form.address.trim(), city: contact.city ?? city }),
        },
        paymentMethod,
        deliveryType,
        ...(note.instructions && { instructions: note.instructions }),
        subtotal: latest.subtotal,
        deliveryCharges: latest.deliveryCharges,
        total: latest.total,
      };
      const next = newAttempt(body, customer);
      attemptDetails.current = customer ? null : { name: form.name, phone: form.phone, email: form.email, address: form.address, city: city || form.city };
      attemptLines.current = lines;
      setAttempt(next);
      await send(next);
    } catch (failure) {
      showTop(userMessage(failure, PLACE_ORDER));
    } finally {
      setSubmitting(false);
    }
  };

  const disabled = !online || submitting || closed || shortfall > 0 || (unpriced && !cityMissing);

  return (
    <Screen header={<ScreenHeader title="Checkout" back />} testID="screen-checkout">
      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {update.required ? <Notice tone="warning">{update.message ? `${UPDATE_TO_ORDER} ${update.message}` : UPDATE_TO_ORDER}</Notice> : null}
        {error ? (
          <Notice tone="error" announce={joinSpoken([error, ...problems])}>
            <Text style={styles.noticeText}>{error}</Text>
            {problems.map((problem) => (
              <Text key={problem} style={styles.noticeText}>
                {`• ${problem}`}
              </Text>
            ))}
            {problems.length > 0 ? (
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
        <DetailsCard guest={!customer} form={form} errors={fieldErrors} onChange={change} saved={guestSaved} onClearSaved={clearSaved} />
        <DeliveryChoice
          value={deliveryType}
          onChange={(next) => {
            setChosenType(next);
            setError(null);
          }}
          deliveryAvailable={deliveryAvailable}
          deliveryPrice={deliveryPrice}
          pickup={settings?.pickup}
          hours={settings?.storeHours}
        >
          <DeliveryFields
            customer={customer}
            form={form}
            errors={fieldErrors}
            onChange={change}
            cities={cityNames}
            city={city}
            cityHint={cityHint}
            addresses={customer ? (addresses.data ?? []) : []}
            savedId={savedId}
            onPick={pickAddress}
            onRemove={(entry) => void forgetAddress(entry)}
            saveThis={saveThis}
            onSaveThis={setSaveThis}
            label={label}
            onLabel={setLabel}
          />
          {quoteQuery.isError && online ? (
            <Text style={styles.problem}>
              {`${userMessage(quoteQuery.error, { action: 'check the prices and stock of your cart' })} `}
              <Text style={styles.link} accessibilityRole="button" onPress={() => void quoteQuery.refetch()}>
                Try again
              </Text>
            </Text>
          ) : null}
        </DeliveryChoice>
        <View style={styles.card}>
          <Text style={type.cardTitle} accessibilityRole="header">
            Payment method
          </Text>
          <RadioRow
            label={pickup ? 'Cash at pickup' : 'Cash on delivery (COD)'}
            hint={pickup ? 'Pay when you collect your order' : 'Pay when your order is delivered'}
            selected={paymentMethod === COD}
            onPress={() => setChosenPayment(COD)}
          />
          {onlineMethods.map((entry) => (
            <RadioRow
              key={entry.value}
              label={entry.label}
              hint={entry.hint}
              selected={paymentMethod === entry.value}
              onPress={() => setChosenPayment(entry.value)}
              testID={`payment-method-${entry.value}`}
            />
          ))}
          {payingOnline ? (
            <Notice tone="info" announce>
              {`After you place the order you go to PayFast to pay ${quote && !plusDelivery ? formatCurrency(total) : 'the total'}. Your card, bank or wallet details are entered there, never in this app. The order is held for you for ${settings?.onlinePayments?.timeoutMinutes ?? DEFAULT_PAYMENT_TIMEOUT_MINUTES} minutes while you pay.${settings?.onlinePayments?.mode === 'sandbox' ? ' (Test mode: no real money is taken.)' : ''}`}
            </Notice>
          ) : null}
        </View>
        <View style={styles.card}>
          <TextField
            label="Order Instructions (Optional)"
            value={instructions}
            onChangeText={setInstructions}
            placeholder="Any special instructions for your order?"
            multiline
            maxLength={MAX_ORDER_INSTRUCTIONS}
            counter={`${instructionsCount}/${MAX_ORDER_INSTRUCTIONS} characters`}
            counterError={tooLong}
            error={tooLong ? ORDER_INSTRUCTIONS_MESSAGES.tooLong : null}
            testID="order-instructions"
          />
        </View>
        {shortfall > 0 ? (
          <Notice tone="info" title={`Minimum order ${formatCurrency(minimum)}`}>
            <Text style={styles.noticeText}>
              {`${minimumOrderHint(minimum, subtotal)} Delivery charges don't count toward it. `}
              <Text style={styles.link} accessibilityRole="link" onPress={() => router.navigate('/cart')}>
                Back to your cart
              </Text>
            </Text>
          </Notice>
        ) : null}
        <View style={styles.card} testID="checkout-summary">
          <Text style={type.cardTitle} accessibilityRole="header">
            Order summary
          </Text>
          {lines.map((line, index) => {
            const quoted = quote?.lines[index];
            const price = quoted?.unitPrice ?? Number(line.price ?? 0);
            const pieces = line.purchase === 'pack' && line.packSize ? ` (${line.quantity * Number(line.packSize)} pieces)` : '';
            return (
              <View key={`${line.product_id ?? line.id}-${index}`} style={styles.line}>
                <ProductImage name={line.name ?? ''} image={line.image} index={index} points={44} iconSize={22} style={styles.thumb} />
                <View style={styles.grow}>
                  <Text style={[type.small, styles.lineName]}>{`${lineTitle(line)} × ${line.quantity}${pieces}`}</Text>
                  {quoted && quoted.problems.length > 0 ? <Text style={styles.lineProblem}>{quoted.problems.join(' ')}</Text> : null}
                </View>
                <Text style={type.label}>{formatCurrency(lineTotal(price, line.quantity))}</Text>
              </View>
            );
          })}
          {quote ? (
            <BillRows
              subtotal={quote.subtotal}
              delivery={deliveryText(pickup, deliveryCharges)}
              deliveryNote={pickup ? 'Pickup from shop' : undefined}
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
          {quote && !pickup && threshold > 0 && quote.subtotal < threshold ? (
            <Text style={styles.free}>{`Add ${formatCurrency(threshold - quote.subtotal)} more for free delivery.`}</Text>
          ) : null}
          <View style={styles.notes}>
            {minimum > 0 ? <Text style={[type.small, styles.muted]}>{`Minimum order: ${formatCurrency(minimum)} in items, before delivery`}</Text> : null}
            <Text style={[type.small, styles.muted]}>Cash on delivery available</Text>
          </View>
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
                  void citiesQuery.refetch();
                }}
              />
              <Button label="Place order" size="lg" disabled style={styles.grow} testID="place-order" />
            </View>
            <Agreement />
          </>
        ) : unconfirmed && attempt ? (
          <>
            <Notice tone="warning" announce>
              {UNCONFIRMED_MESSAGE}
            </Notice>
            {/* Try again sends the order as it was. It may already exist: a customer can check My orders; a
                guest has no order list here, so changing it means asking the shop. */}
            {customer ? (
              <Text style={[type.small, styles.muted, styles.center]} testID="try-again-note">
                Try again sends your order as it was. To change it, check My orders first, then{' '}
                <Text style={styles.link} accessibilityRole="link" onPress={() => router.navigate('/cart')}>
                  go back to your cart
                </Text>
                .
              </Text>
            ) : (
              <Text style={[type.small, styles.muted, styles.center]} testID="try-again-note">
                {`Try again sends your order as it was. It may already have been placed: to change it, call or WhatsApp us on ${STORE_CONTACT.phoneDisplay}.`}
              </Text>
            )}
            <View style={styles.row}>
              {customer ? <Button label="My orders" tone="outline" size="lg" style={styles.grow} onPress={() => router.navigate('/orders')} /> : null}
              <Button label="Try again" size="lg" style={styles.grow} busy={submitting} onPress={() => void send(attempt)} testID="try-again" />
            </View>
          </>
        ) : update.required ? (
          <>
            <Button label="Update the app" size="xl" block disabled={!update.storeUrl} onPress={() => update.storeUrl && openExternal(update.storeUrl)} />
            <Text style={[type.small, styles.muted, styles.center]}>You can still browse and see your orders.</Text>
          </>
        ) : loginRequired ? (
          <>
            <Notice tone="error">{LOGIN_TO_ORDER}</Notice>
            <Button label="Log in" tone="navy" size="lg" block onPress={() => router.navigate(loginHref('/checkout'))} />
          </>
        ) : (
          <>
            <View style={styles.totalRow}>
              <Text style={[type.small, styles.soft]}>Total</Text>
              <Text style={type.total}>{quote ? totalText(total, plusDelivery) : '…'}</Text>
            </View>
            <Button
              label={submitting ? 'Placing order...' : payingOnline ? 'Place order and pay' : 'Place order'}
              size="xl"
              block
              busy={submitting}
              disabled={disabled}
              onPress={() => void placeOrder()}
              testID="place-order"
            />
            <Agreement />
          </>
        )}
      </View>
    </Screen>
  );
}

/** Under Place order, as on the website (app/checkout/client.tsx): the terms the order is placed on. */
function Agreement() {
  return (
    <Text style={[type.small, styles.muted, styles.center]} testID="order-agreement">
      By placing your order you agree to our{' '}
      <Text style={styles.link} accessibilityRole="link" onPress={() => void openSitePage(SITE_PAGES.terms)}>
        Terms &amp; conditions
      </Text>{' '}
      and{' '}
      <Text style={styles.link} accessibilityRole="link" onPress={() => void openSitePage(SITE_PAGES.returnPolicy)}>
        Return &amp; refund policy
      </Text>
      .
    </Text>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 24, gap: 12 },
  card: { gap: 12, padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  noticeText: { ...font(600), fontSize: 14, lineHeight: 20, color: colors.navy },
  link: { ...font(800), color: colors.cobalt, textDecorationLine: 'underline' },
  problem: { ...font(700), fontSize: 13, lineHeight: 18, color: colors.sale },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 44, height: 44, borderRadius: 12 },
  lineName: { ...font(800) },
  grow: { flex: 1 },
  muted: { color: colors.inkMuted },
  notes: { gap: 2 },
  lineProblem: { ...font(700), fontSize: 13, lineHeight: 18, color: colors.sale },
  center: { textAlign: 'center' },
  soft: { color: colors.inkSoft },
  bold: { ...font(700), color: colors.navy },
  free: {
    ...font(600),
    fontSize: 14,
    lineHeight: 20,
    color: colors.navy,
    backgroundColor: colors.tintGreen,
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  sticky: { gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
});
