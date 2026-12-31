// The Payment screen (/payment/<id>; SCREENS_AND_FLOWS "Payment (online orders)"; the website's
// app/payment/[result]/client.tsx): opens PayFast's page in the phone's browser and shows where the
// payment stands, by the server's answer only (src/payments/usePayment.ts; docs/plans/payfast.md). While a
// payment may have gone through (the bank hasn't finished, or PayFast couldn't be asked) there is a clock
// and no way to pay a second time. Cancel the order asks first.
import { router, useLocalSearchParams } from 'expo-router';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import CircleX from 'lucide-react-native/icons/circle-x';
import Clock from 'lucide-react-native/icons/clock';
import CreditCard from 'lucide-react-native/icons/credit-card';
import Package from 'lucide-react-native/icons/package';
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { joinSpoken } from '@/a11y/announce';
import { useAnnouncement } from '@/a11y/useAnnouncement';
import { ApiError, userMessage } from '@/api/errors';
import type { PaymentState } from '@/api/payments';
import { loginHref } from '@/auth/redirect';
import { ScreenHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { Skeleton } from '@/components/ui/Skeleton';
import { EmptyState, LoadError, OfflineFormNote, OfflineNothing, Ring } from '@/components/ui/States';
import { formatCurrency } from '@/lib/currency';
import { useOnline } from '@/offline/network';
import { cartGivenBack, showPayment } from '@/payments/pending';
import { heldUntil, paymentView, type PaymentView } from '@/payments/state';
import { CHECK, usePayer, usePayment, type PaymentPhase } from '@/payments/usePayment';
import { colors, shadowCard } from '@/theme/tokens';
import { HEADING_SCALE, type } from '@/theme/type';

type Look = 'tick' | 'clock' | 'cross' | 'card';

const RELEASED_LATE =
  'The payment was not completed in time, so the order was cancelled and nothing was charged. If money left your account, contact us with your order number and we will sort it out.';

const BUSY: Record<Exclude<PaymentPhase, 'idle'>, { title: string; text: string }> = {
  opening: { title: 'Opening PayFast…', text: 'This takes a few seconds.' },
  paying: { title: 'Waiting for your payment…', text: 'Finish paying on PayFast’s page, then come back to the app.' },
  checking: { title: 'Checking your payment…', text: 'We are confirming your payment with PayFast. This takes a few seconds.' },
  cancelling: { title: 'Cancelling the order…', text: 'This takes a few seconds.' },
};

/** The words for the server's answer. */
export function paymentWords(state: PaymentState, cartBack: boolean): { look: Look; title: string; text: string } {
  const until = heldUntil(state.expiresAt);
  const held = until ? ` until ${until}` : '';
  const words: Record<PaymentView, { look: Look; title: string; text: string }> = {
    paid: {
      look: 'tick',
      title: 'Payment received',
      text: `Thank you. PayFast confirmed your payment of ${formatCurrency(state.total)}, and your order is approved: we are getting it ready.`,
    },
    processing: {
      look: 'clock',
      title: 'Payment still processing',
      text: 'PayFast says your bank hasn’t finished this payment yet, so please don’t pay again. Your order is approved once PayFast confirms the payment; if it doesn’t go through, the order is cancelled after its deadline.',
    },
    unconfirmed: {
      look: 'clock',
      title: 'We couldn’t confirm your payment yet',
      text: 'We couldn’t get PayFast’s answer about this payment, so please don’t pay again yet. We keep checking. If money left your account, your order is approved once PayFast confirms it.',
    },
    toPay: {
      look: 'card',
      title: 'Pay for your order',
      text: `Your order is held for you${held}. Your card, bank or wallet details are entered on PayFast’s page, never in this app.`,
    },
    notCompleted: {
      look: 'cross',
      title: 'Payment not completed',
      text: `No money was taken for this attempt. Your order is still held for you${held}: ${state.canRetry ? 'try again, or cancel it' : 'you can cancel it'}.`,
    },
    cancelled: {
      look: 'cross',
      title: 'Order cancelled',
      text: `Your order was cancelled and nothing was charged.${cartBack ? ' Its items are back in your cart.' : ''}`,
    },
    failed: { look: 'cross', title: 'Payment failed', text: `${RELEASED_LATE}${cartBack ? ' Its items are back in your cart.' : ''}` },
    expired: { look: 'cross', title: 'Payment expired', text: `${RELEASED_LATE}${cartBack ? ' Its items are back in your cart.' : ''}` },
  };
  return words[paymentView(state)];
}

const ICONS: Record<Look, { icon: ReactNode; background: string }> = {
  tick: { icon: <CircleCheck size={30} color={colors.tintGreenInk} strokeWidth={2} />, background: colors.tintGreen },
  clock: { icon: <Clock size={30} color={colors.tintAmberInk} strokeWidth={2} />, background: colors.tintAmber },
  cross: { icon: <CircleX size={30} color={colors.sale} strokeWidth={2} />, background: colors.tintRose },
  card: { icon: <CreditCard size={30} color={colors.tintBlueInk} strokeWidth={2} />, background: colors.tintBlue },
};

export function PaymentScreen() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const id = String(orderId ?? '');
  const payer = usePayer(id);
  // The return link (bdh://payment/<id>) must not open this order's screen a second time.
  useEffect(() => showPayment(id), [id]);
  return (
    <Screen header={<ScreenHeader title="Payment" back />} testID="screen-payment">
      <ScrollView contentContainerStyle={styles.content}>
        {payer === null ? (
          <EmptyState icon={<Package size={34} color={colors.navy} strokeWidth={2} />} title="Please log in to see this order." testID="payment-login">
            <Button label="Log in" tone="navy" size="lg" onPress={() => router.navigate(loginHref(`/payment/${id}`))} />
          </EmptyState>
        ) : (
          <Payment key={id} id={id} payer={payer} />
        )}
      </ScrollView>
    </Screen>
  );
}

function Loading() {
  return (
    <View style={styles.loading} testID="payment-loading" accessibilityLabel="Checking your payment…">
      <Skeleton height={56} width={56} radius={999} />
      <Skeleton height={32} width={240} />
      <Skeleton height={120} radius={24} />
    </View>
  );
}

function Payment({ id, payer }: { id: string; payer: ReturnType<typeof usePayer> }) {
  const online = useOnline();
  const { state, error, phase, problem, loading, pay, cancel, checkAgain } = usePayment(payer, id);
  const [asking, setAsking] = useState(false);

  // Offline there is nothing to wait for: the last answer shows, and the check goes on once it is back.
  const busy = phase !== 'idle' && !(phase === 'checking' && !online) ? BUSY[phase] : null;
  const words = state ? paymentWords(state, cartGivenBack(id)) : null;
  const shown = busy ? { look: 'clock' as Look, ...busy } : words;
  useAnnouncement(shown ? joinSpoken([shown.title, shown.text]) : null);

  if (!shown) {
    if (error instanceof ApiError && [401, 403, 404].includes(error.status)) {
      return (
        <EmptyState icon={<Package size={34} color={colors.navy} strokeWidth={2} />} title="Order not found" testID="payment-not-found">
          <Button label="Back to shopping" size="lg" onPress={() => router.navigate('/products')} />
        </EmptyState>
      );
    }
    if (!online) return <OfflineNothing onRetry={() => void checkAgain()} />;
    if (error && !loading) return <LoadError message={userMessage(error, CHECK)} onRetry={() => void checkAgain()} />;
    return <Loading />;
  }

  const view = state ? paymentView(state) : null;
  const waiting = phase !== 'idle' || !online;
  const icon = ICONS[shown.look];
  const amount = state ? formatCurrency(state.total) : '';
  const seeOrder = () => router.replace(`/order-confirmation/${id}`);

  return (
    <>
      <View style={styles.card} testID={busy ? 'payment-busy' : `payment-${view}`}>
        <Ring size={56} background={icon.background}>
          {icon.icon}
        </Ring>
        <Text style={type.hero} accessibilityRole="header" maxFontSizeMultiplier={HEADING_SCALE}>
          {shown.title}
        </Text>
        <Text style={[type.body, styles.soft]}>{[`Order #${id}`, amount].filter(Boolean).join(' · ')}</Text>
        <Text style={type.body}>{shown.text}</Text>
      </View>
      {problem && !busy ? (
        <Notice tone="error" announce>
          {problem}
        </Notice>
      ) : null}
      {view === 'notCompleted' && !busy && !state!.canRetry ? (
        <Notice tone="info">Too many attempts for this order. Please call or WhatsApp us, or cancel it and order again.</Notice>
      ) : null}
      <OfflineFormNote />
      {view === null || phase === 'paying' ? null : (
        <View style={styles.buttons}>
          {view === 'toPay' || (view === 'notCompleted' && state!.canRetry) ? (
            <Button
              label={view === 'toPay' ? `Pay ${amount} now` : 'Try paying again'}
              size="xl"
              block
              busy={phase === 'opening'}
              disabled={waiting}
              onPress={() => void pay()}
              testID="payment-pay"
            />
          ) : null}
          {view === 'toPay' || view === 'notCompleted' ? (
            <Button label="Cancel the order" tone="outline" size="lg" block disabled={waiting} onPress={() => setAsking(true)} testID="payment-cancel" />
          ) : null}
          {view === 'processing' || view === 'unconfirmed' ? (
            <>
              <Button label="Check again" size="lg" block busy={phase === 'checking' && online} disabled={waiting} onPress={() => void checkAgain()} />
              <Button label="View your order" tone="outline" size="lg" block onPress={seeOrder} />
            </>
          ) : null}
          {view === 'paid' ? <Button label="View your order" size="lg" block onPress={seeOrder} /> : null}
          {view === 'cancelled' || view === 'failed' || view === 'expired' ? (
            <Button label="Go to your cart" size="lg" block onPress={() => router.navigate('/cart')} />
          ) : null}
          {view === 'paid' || view === 'cancelled' || view === 'failed' || view === 'expired' ? (
            <Button label="Continue shopping" tone="outline" size="lg" block onPress={() => router.navigate('/products')} />
          ) : null}
        </View>
      )}
      <Dialog visible={asking} onRequestClose={() => setAsking(false)} testID="payment-cancel-dialog">
        <Text style={[type.section, styles.center]} accessibilityRole="header">
          Cancel this order?
        </Text>
        <Text style={[type.body, styles.soft, styles.center]}>Nothing has been charged. The items go back into your cart.</Text>
        <Button
          label="Yes, cancel the order"
          tone="danger"
          size="lg"
          block
          onPress={() => {
            setAsking(false);
            void cancel();
          }}
        />
        <Button label="Keep the order" tone="outline" size="lg" block onPress={() => setAsking(false)} />
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 24, gap: 12 },
  loading: { gap: 12 },
  card: { gap: 10, padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  soft: { color: colors.inkSoft },
  center: { textAlign: 'center' },
  buttons: { gap: 10 },
});
