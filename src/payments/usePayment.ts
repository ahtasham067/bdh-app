// The Payment screen's logic (docs/plans/payfast.md). Its rules:
// - Only the server's answer says where a payment stands (`fetchPayment`, never saved on the phone).
// - A start and a cancel always follow a fresh answer: nothing is started while a payment is under way,
//   and no order is given up that was paid meanwhile.
// - One thing at a time: a second tap while something runs does nothing.
// - From the moment PayFast's page is opened, what was known before counts for nothing: until the server
//   answers, the payment is "unconfirmed" (it may have gone through), even with no connection.
// It asks again by itself when the app comes back to the front, when the connection is back (TanStack
// Query's focus and online managers), when the screen is shown again, while a payment is under way, and
// at the deadline.
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { NavigationContext } from 'expo-router/react-navigation';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';

import { cancelPayment, fetchPayment, type Payer, type PaymentState } from '@/api/payments';
import { ApiError, serverMessage, userMessage } from '@/api/errors';
import { getGuestToken } from '@/auth/session';
import { useSessionStatus } from '@/auth/useSession';
import { refreshOrders } from '@/orders/hooks';
import { NoBrowserError, openPayPage } from '@/payments/payPage';
import { forgetPayment, giveCartBack, rememberPayment } from '@/payments/pending';
import { startPayment, startRequested, takeStartRequest } from '@/payments/start';
import { isReleased, isSettled, isUnderWay, mayStart, nextCheck, paymentView } from '@/payments/state';

export const paymentKey = (orderId: string) => ['payment', orderId] as const;

/** PayFast's record can be a moment behind the customer who closed its page: one more look before "not completed". */
export const SECOND_LOOK_MS = 3_000;

const TOO_MANY = 'Too many tries in a short time. Please wait a few minutes, then check again.';
/** What asking about a payment says when it fails. */
export const CHECK = { action: 'check your payment', byStatus: { 429: TOO_MANY } };
const START = { action: 'start the payment', byStatus: { 429: TOO_MANY } };
const CANCEL = { action: 'cancel the order', byStatus: { 429: TOO_MANY } };
export const NO_BROWSER = 'We couldn’t open the payment page: this phone has no web browser that is switched on. Nothing was paid.';

/** What the screen is busy with; `idle`: it shows the state. */
export type PaymentPhase = 'idle' | 'opening' | 'paying' | 'checking' | 'cancelling';

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Who pays: a guest with the order's token kept on this phone, else the logged-in customer. Undefined
 * while the token is being read; null: neither, so the customer has to log in.
 */
export function usePayer(orderId: string): Payer | null | undefined {
  const signedIn = useSessionStatus() === 'signedIn';
  const [read, setRead] = useState<{ orderId: string; token: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.resolve()
      .then(() => getGuestToken(orderId))
      .catch(() => null) // not an order number, or the secure store can't be read
      .then((token) => {
        if (live) setRead({ orderId, token });
      });
    return () => {
      live = false;
    };
  }, [orderId]);
  if (read?.orderId !== orderId) return undefined;
  if (read.token) return { orderId, guestToken: read.token };
  return signedIn ? { orderId, guestToken: null } : null;
}

/** An answer came: a settled payment is forgotten here, a released order's items go back into the cart. */
function noteAnswer(client: QueryClient, state: PaymentState, before: PaymentState | undefined): void {
  if (state.paymentStatus === 'paid') forgetPayment(state.orderId);
  else if (isReleased(state)) giveCartBack(state.orderId);
  // My orders and the order's own page show the change the next time they are looked at.
  if (before ? before.paymentStatus !== state.paymentStatus : isSettled(state)) refreshOrders(client, state.orderId);
}

export function usePayment(payer: Payer | null | undefined, orderId: string) {
  const client = useQueryClient();
  const navigation = useContext(NavigationContext);
  const key = paymentKey(orderId);
  const [phase, setPhase] = useState<PaymentPhase>(() => (startRequested(orderId) ? 'opening' : 'idle'));
  const [problem, setProblem] = useState<string | null>(null);
  const busy = useRef(false);
  /** How many answers in a row have said that a payment is under way. */
  const underWay = useRef(0);

  const query = useQuery<PaymentState>({
    queryKey: key,
    queryFn: async ({ signal }) => {
      const before = client.getQueryData<PaymentState>(key);
      const state = await fetchPayment(payer!, { signal });
      underWay.current = isUnderWay(state) ? underWay.current + 1 : 0;
      noteAnswer(client, state, before);
      return state;
    },
    enabled: Boolean(payer),
    staleTime: 0,
    refetchInterval: ({ state }) => (state.data && (navigation?.isFocused() ?? true) ? nextCheck(state.data, underWay.current) : false),
  });
  const { refetch } = query;

  /** Where the payment stands now, or null when the server couldn't say (the problem is shown). */
  const look = useCallback(async (): Promise<PaymentState | null> => {
    const result = await refetch({ cancelRefetch: false });
    if (result.isError) {
      setProblem(userMessage(result.error, CHECK));
      return null;
    }
    return result.data ?? null;
  }, [refetch]);

  // Shown again (back from the order's page, or another tab): asked again.
  useEffect(() => navigation?.addListener('focus', () => void refetch({ cancelRefetch: false })), [navigation, refetch]);

  /** One action at a time, from its first tap until its last answer. */
  const run = useCallback(async (first: PaymentPhase, action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setProblem(null);
    setPhase(first);
    try {
      await action();
    } finally {
      busy.current = false;
      setPhase('idle');
    }
  }, []);

  const pay = useCallback(
    () =>
      run('opening', async () => {
        if (!payer) return;
        const now = await look();
        if (!now || !mayStart(now)) return;
        let link: string;
        try {
          link = await startPayment(payer);
        } catch (error) {
          // PayFast itself didn't answer (502): the server says so in its own words.
          setProblem((error instanceof ApiError && error.code === 'provider_unavailable' && serverMessage(error)) || userMessage(error, START));
          // Refused (paid or released meanwhile, no attempts left, switched off): the state says the rest.
          if (error instanceof ApiError) await refetch({ cancelRefetch: false });
          return;
        }
        rememberPayment({ orderId, guest: Boolean(payer.guestToken) });
        // PayFast's page opens: from here on, only a new answer says that nothing was paid.
        client.setQueryData<PaymentState>(key, { ...now, lastAttempt: { status: 'initiated' }, processing: false, outcome: undefined });
        setPhase('paying');
        try {
          await openPayPage(link);
        } catch (error) {
          setProblem(error instanceof NoBrowserError ? NO_BROWSER : userMessage(error, START));
        }
        setPhase('checking');
        const after = await look();
        if (after && paymentView(after) === 'notCompleted' && after.lastAttempt?.status === 'initiated') {
          await wait(SECOND_LOOK_MS);
          await look();
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is made from orderId
    [client, look, orderId, payer, refetch, run],
  );

  const cancel = useCallback(
    () =>
      run('cancelling', async () => {
        if (!payer) return;
        const now = await look();
        // Paid, under way or released meanwhile: the screen shows that instead.
        if (!now || isSettled(now) || isUnderWay(now)) return;
        try {
          const state = await cancelPayment(payer);
          noteAnswer(client, state, now);
          client.setQueryData(key, state);
        } catch (error) {
          setProblem(userMessage(error, CANCEL));
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is made from orderId
    [client, look, orderId, payer, run],
  );

  const checkAgain = useCallback(() => run('checking', async () => void (await look())), [look, run]);

  // "Place order and pay", or "Pay ₨X now" on an order: this screen was opened to pay.
  useEffect(() => {
    if (payer && takeStartRequest(orderId)) void pay();
  }, [orderId, pay, payer]);

  return { state: query.data, error: query.error, loading: query.isFetching, phase, problem, pay, cancel, checkAgain };
}
