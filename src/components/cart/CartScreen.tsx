// Cart (/cart; SCREENS_AND_FLOWS "Cart"; designs 12, 12b, 40, 49, 51; the website's app/cart/client.tsx):
// the lines kept on the phone, priced by the server (POST /api/cart/quote) every time the cart changes
// and when the phone is back online; the order summary (the server's bill), Continue shopping, and a
// bar with the total and Proceed to checkout. Checkout waits while a line needs attention, the items
// are below the minimum order, the shop is closed today, or the phone is offline.
import { router } from 'expo-router';
import WifiOff from 'lucide-react-native/icons/wifi-off';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';

import { announce, joinSpoken } from '@/a11y/announce';
import { useAnnouncement } from '@/a11y/useAnnouncement';
import type { CartQuote, QuotedLine } from '@/api/checkout';
import { userMessage } from '@/api/errors';
import { useOrdering } from '@/api/queries';
import { lineKey, lineTitle, removeLine, repriceLines, setLineQuantity, useCartLines, type CartLine } from '@/cart/cart';
import { useCartQuote } from '@/checkout/hooks';
import { ScreenHeader } from '@/components/AppHeader';
import { BillRows, totalText } from '@/components/cart/BillRows';
import { CartLineRow, minimumOf } from '@/components/cart/CartLineRow';
import { CartIcon, CashIcon } from '@/components/ink/icons';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { EmptyState } from '@/components/ui/States';
import { quantitySpoken } from '@/components/ui/Stepper';
import { lineStyles } from '@/components/ui/line';
import { unitName } from '@/lib/client/purchase';
import { formatCurrency } from '@/lib/currency';
import { NORMAL_DELIVERY_NOTE, PICKUP_OUTLET } from '@/lib/delivery-type';
import { closedMessage } from '@/lib/delivery-slots';
import { minimumOrderHint, minimumOrderShortfall } from '@/lib/minimum-order';
import { lineTotal, sumMoney } from '@/lib/money';
import { useOnline } from '@/offline/network';
import { font } from '@/theme/fonts';
import { colors, shadowCard } from '@/theme/tokens';
import { type } from '@/theme/type';

const CHECK_CART = { action: 'check the prices and stock of your cart' };
export const OFFLINE_ORDER_MESSAGE = 'You’re offline. Connect to the internet to check prices and place your order.';

/** The delivery charge as the cart shows it: "At checkout" (priced from the city there), "Free", or the charge. */
export function cartDelivery(quote: CartQuote | undefined, online: boolean): string {
  if (!quote) return online ? '…' : 'At checkout';
  if (quote.deliveryCharges === null) return 'At checkout';
  return quote.deliveryCharges === 0 ? 'Free' : formatCurrency(quote.deliveryCharges);
}

/** The website's notes under the cart's bill: how delivery is charged, the promise, pickup, the minimum, COD. */
export function cartNotes(quote: CartQuote | undefined): string[] {
  const notes: string[] = [];
  if (quote) {
    const threshold = quote.freeDeliveryThreshold;
    notes.push(
      `Delivery: worked out at checkout from your city and your parcel's weight${threshold > 0 ? `; free on orders of ${formatCurrency(threshold)} or more` : ''}`,
    );
    notes.push(NORMAL_DELIVERY_NOTE);
  }
  notes.push(`Or pick up from our shop (${PICKUP_OUTLET.area}, Sahiwal) for free`);
  if (quote && quote.minimumOrderAmount > 0) notes.push(`Minimum order: ${formatCurrency(quote.minimumOrderAmount)} in items, before delivery`);
  return notes;
}

/** The lines whose price changed since they went into the cart, with nothing else wrong. */
const changedPrices = (quote: CartQuote | undefined, lines: CartLine[]) =>
  (quote?.lines ?? [])
    .map((quoted, index) => ({ quoted, line: lines[index] }))
    .filter(({ quoted, line }) => line && quoted.priceChanged && quoted.problems.length === 1);

export function CartScreen() {
  const online = useOnline();
  const lines = useCartLines();
  const quoteQuery = useCartQuote(lines);
  const quote = quoteQuery.data && quoteQuery.data.lines.length === lines.length ? quoteQuery.data : undefined;
  const ordering = useOrdering().data;
  // Why a line's last change didn't go through, with that change's number (each refusal is said).
  const [lineMessages, setLineMessages] = useState<Record<string, { text: string; at: number }>>({});
  const attempts = useRef(0);
  const refuse = (key: string, text: string) => setLineMessages((current) => ({ ...current, [key]: { text, at: ++attempts.current } }));

  // A price that changed since the item went into the cart: the cart takes the new price, and says so.
  const [seenQuote, setSeenQuote] = useState<CartQuote | undefined>(undefined);
  const [priceNotes, setPriceNotes] = useState<string[]>([]);
  if (quote !== seenQuote) {
    setSeenQuote(quote);
    const changed = changedPrices(quote, lines);
    if (changed.length > 0) setPriceNotes(changed.map(({ quoted }) => `The price of “${quoted.title}” is now ${formatCurrency(quoted.unitPrice)}.`));
  }
  useEffect(() => {
    const changed = changedPrices(quote, lines);
    if (changed.length > 0) repriceLines(changed.map(({ quoted, line }) => ({ line, price: quoted.unitPrice, originalPrice: quoted.originalPrice })));
  }, [quote, lines]);

  const quotedFor = (index: number): QuotedLine | undefined => quote?.lines[index];
  // Before the server answers (or offline), the prices each line was saved with, as the website shows them.
  const subtotal = quote?.subtotal ?? sumMoney(lines.map((line) => lineTotal(Number(line.price ?? 0), line.quantity)));
  const minimum = quote?.minimumOrderAmount ?? 0;
  const shortfall = quote ? minimumOrderShortfall(subtotal, minimum) : 0;
  const problemCount = quote ? quote.lines.filter((line) => line.problems.length > 0).length : 0;
  const closed = Boolean(ordering && !ordering.open);
  const canCheckout = online && lines.length > 0 && (!quote || quote.ok) && shortfall === 0 && !closed;
  const plusDelivery = !quote || quote.deliveryCharges === null;
  const total = quote ? (quote.total ?? quote.subtotal) : subtotal;

  // Said to VoiceOver and TalkBack as they appear or change (src/a11y). They vanish until the next quote
  // (`quote` is undefined while the lines differ from the quoted ones: through the 250 ms wait before
  // it is asked for, then its fetch), so they are held meanwhile: one back unchanged isn't said again.
  const quoting = online && lines.length > 0 && !quoteQuery.isError && (quoteQuery.isFetching || !quote);
  const attention =
    problemCount === 1
      ? 'One item needs your attention before checkout. Please see the item above.'
      : `${problemCount} items need your attention before checkout. Please see the items above.`;
  const minimumTitle = `Minimum order ${formatCurrency(minimum)}`;
  const minimumText = `${minimumOrderHint(minimum, subtotal)} Delivery charges don't count toward it.`;
  useAnnouncement(online && problemCount > 0 ? attention : null, { hold: quoting });
  useAnnouncement(shortfall > 0 ? joinSpoken([minimumTitle, minimumText]) : null, { hold: quoting });

  /** Applies a quantity by the cart's rules; true when it went through as asked (no message). */
  const setQuantity = (line: CartLine, quantity: number, quoted?: QuotedLine): boolean => {
    const key = lineKey(line);
    const limit = quoted?.available ?? null;
    const least = minimumOf(line, quoted);
    if (limit !== null && quantity > limit) {
      const unit = line.purchase === 'pack' ? 'pack' : 'single';
      refuse(key, limit > 0 ? `Only ${limit} ${unitName(unit, limit)} ${limit === 1 ? 'is' : 'are'} available.` : 'This item is out of stock.');
      if (limit > 0) setLineQuantity(line, limit);
      return false;
    }
    if (quantity < least) refuse(key, `Bulk orders start at ${least} pieces.`);
    else setLineMessages((current) => (current[key] ? { ...current, [key]: { text: '', at: 0 } } : current));
    setLineQuantity(line, Math.max(least, quantity));
    return quantity >= least;
  };

  // A quantity being typed, per line, until editing ends: then it goes through the same rules as − and +
  // (an empty entry is the line's minimum, as the website's `parseInt(value) || least`). The website
  // applies every keystroke; the app waits for the end of editing, or for the keyboard to hide (Android's
  // back closes it without ending the editing). While the keyboard is up, a tap on the list only closes it
  // (the default keyboardShouldPersistTaps), so −, +, the bin and the links never act on a half-typed
  // number; Proceed to checkout, outside the list, applies it and stays (see the button).
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  // A line gone from the cart takes its draft with it (a line added again starts from its quantity).
  const keys = lines.map(lineKey).join('|');
  const [seenKeys, setSeenKeys] = useState(keys);
  if (keys !== seenKeys) {
    setSeenKeys(keys);
    const live = new Set(lines.map(lineKey));
    setDrafts((current) => Object.fromEntries(Object.entries(current).filter(([key]) => live.has(key))));
  }
  const dropDraft = (key: string) =>
    setDrafts((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  const commitDraft = (line: CartLine, quoted?: QuotedLine) => {
    const key = lineKey(line);
    const text = drafts[key];
    if (text === undefined) return;
    dropDraft(key);
    const quantity = parseInt(text, 10) || minimumOf(line, quoted);
    // Said here, however the editing ended (the field's end, the keyboard hidden, Proceed to checkout);
    // a refusal is said by its line.
    if (setQuantity(line, quantity, quoted) && quantity !== line.quantity) {
      announce(quantitySpoken(quantity, unitName(line.purchase === 'pack' ? 'pack' : 'single', quantity)));
    }
  };
  const commitDrafts = () => lines.forEach((line, index) => commitDraft(line, quotedFor(index)));
  useEffect(() => {
    const hidden = Keyboard.addListener('keyboardDidHide', commitDrafts);
    return () => hidden.remove();
  });

  if (lines.length === 0) {
    return (
      <Screen header={<ScreenHeader title="Your cart" />} testID="screen-cart">
        <ScrollView contentContainerStyle={styles.content}>
          <EmptyState
            icon={<CartIcon size={30} color={colors.navy} />}
            title="Your cart is empty"
            text="Start shopping to add items to your cart"
            testID="cart-empty"
          >
            <Button label="Continue shopping" size="lg" onPress={() => router.navigate('/products')} />
          </EmptyState>
        </ScrollView>
      </Screen>
    );
  }

  const threshold = quote?.freeDeliveryThreshold ?? 0;
  return (
    <Screen header={<ScreenHeader title="Your cart" />} testID="screen-cart">
      <ScrollView
        contentContainerStyle={styles.content}
        // The number pad has no return key on iOS: dragging the list or tapping outside closes it.
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
      >
        {!online ? <Notice tone="info">Prices will be checked when you’re online.</Notice> : null}
        {closed && ordering ? (
          <Notice tone="warning" title="The shop is closed today">
            {`${closedMessage(ordering)} Your cart is kept for then.`}
          </Notice>
        ) : null}
        {shortfall > 0 ? (
          <Notice tone="warning" title={minimumTitle}>
            {minimumText}
          </Notice>
        ) : null}
        {priceNotes.length > 0 ? (
          <Notice tone="info" title="Some prices have changed" announce>
            {`${priceNotes.join(' ')} Your cart shows the current prices.`}
          </Notice>
        ) : null}
        {quoteQuery.isError && online ? (
          <Notice tone="error" announce={userMessage(quoteQuery.error, CHECK_CART)}>
            <Text style={styles.noticeText}>
              {`${userMessage(quoteQuery.error, CHECK_CART)} `}
              <Text style={styles.link} accessibilityRole="button" onPress={() => void quoteQuery.refetch()}>
                Try again
              </Text>
            </Text>
          </Notice>
        ) : null}
        {lines.map((line, index) => {
          const quoted = quotedFor(index);
          return (
            <CartLineRow
              key={lineKey(line)}
              line={line}
              quoted={quoted}
              index={index}
              message={lineMessages[lineKey(line)]?.text || undefined}
              messageKey={lineMessages[lineKey(line)]?.at}
              quoting={quoting}
              onQuantity={(quantity) => {
                dropDraft(lineKey(line));
                setQuantity(line, quantity, quoted);
              }}
              onRemove={() => {
                dropDraft(lineKey(line));
                removeLine(line);
                announce(`${lineTitle(line)} removed from your cart`);
              }}
              draft={drafts[lineKey(line)] ?? null}
              onDraft={(text) => setDrafts((current) => ({ ...current, [lineKey(line)]: text }))}
              onCommit={() => commitDraft(line, quoted)}
            />
          );
        })}
        <View style={styles.card} testID="cart-summary">
          <Text style={type.cardTitle} accessibilityRole="header">
            Order summary
          </Text>
          <BillRows
            subtotal={subtotal}
            delivery={cartDelivery(quote, online)}
            roundingAdjustment={quote?.roundingAdjustment}
            total={total}
            plusDelivery={plusDelivery}
          />
          {quote && threshold > 0 && quote.subtotal < threshold ? (
            <Text style={styles.free}>{`Add ${formatCurrency(threshold - quote.subtotal)} more for free delivery.`}</Text>
          ) : null}
          {cartNotes(quote).map((note) => (
            <Text key={note} style={[type.small, styles.muted]}>
              {note}
            </Text>
          ))}
          <View style={styles.cod}>
            <CashIcon size={18} color={colors.inkSoft} />
            <Text style={[type.small, styles.soft]}>Cash on delivery available</Text>
          </View>
          {online && quoteQuery.isFetching ? (
            <Text style={[type.small, styles.muted]} accessibilityLiveRegion="polite">
              Checking prices and stock…
            </Text>
          ) : null}
        </View>
        <Button label="Continue shopping" tone="outline" size="lg" block onPress={() => router.navigate('/products')} />
      </ScrollView>
      <View style={styles.sticky}>
        {!online ? (
          <View style={styles.offline}>
            <WifiOff size={18} color={colors.navy} strokeWidth={2} />
            <Text style={[type.small, styles.bold, styles.grow]}>{OFFLINE_ORDER_MESSAGE}</Text>
          </View>
        ) : problemCount > 0 ? (
          <Text style={styles.attention} accessibilityRole="alert">
            {attention}
          </Text>
        ) : (
          <View style={[lineStyles.row, styles.totalRow]}>
            <Text style={[type.small, styles.soft]}>Total</Text>
            <Text style={[type.total, lineStyles.end]}>{totalText(total, plusDelivery)}</Text>
          </View>
        )}
        <Button
          label="Proceed to checkout"
          size="lg"
          block
          disabled={!canCheckout}
          onPress={() => {
            // A quantity still being typed is applied first, and the cart stays: the rules may change it
            // (the stock, a bulk minimum) and say why here. The next tap goes on.
            if (Object.keys(drafts).length > 0) {
              commitDrafts();
              Keyboard.dismiss();
              return;
            }
            router.push('/checkout');
          }}
          testID="proceed-to-checkout"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 24, gap: 12 },
  card: { gap: 12, padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  muted: { color: colors.inkMuted },
  soft: { color: colors.inkSoft },
  bold: { ...font(700), color: colors.navy },
  grow: { flex: 1 },
  cod: { flexDirection: 'row', alignItems: 'center', gap: 6 },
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
  noticeText: { ...font(600), fontSize: 14, lineHeight: 20, color: colors.navy },
  link: { ...font(800), color: colors.cobalt, textDecorationLine: 'underline' },
  sticky: {
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  totalRow: { alignItems: 'baseline' },
  offline: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  attention: { ...font(700), fontSize: 13, lineHeight: 18, color: colors.sale },
});
