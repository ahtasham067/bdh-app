// The app was closed or killed while a customer paid (docs/plans/payfast.md): on a cold start, the newest
// online order whose payment isn't settled opens on the Payment screen, which asks the server. Once per
// launch, and not when a link or a tapped notification opened the app: those say where to go. A
// customer's order waits for their login (its entry goes at logout anyway). Rendered before PushObserver
// (app/_layout.tsx), which clears the tap that launched the app.
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { router, useRootNavigationState } from 'expo-router';
import { useEffect } from 'react';

import { sessionStatus } from '@/auth/session';
import { pendingPayments } from '@/payments/pending';

let looked = false;

/** A development build is opened by the launcher's own link, which leads nowhere in the app. */
const isLink = (url: string | null) => Boolean(url && !url.includes('expo-development-client') && !/^exp/.test(url));

export function PaymentObserver() {
  const ready = Boolean(useRootNavigationState()?.key);
  useEffect(() => {
    if (!ready || looked) return;
    looked = true;
    if (Notifications.getLastNotificationResponse()) return;
    void Linking.getInitialURL()
      .catch(() => null)
      .then((url) => {
        if (isLink(url)) return;
        const signedIn = sessionStatus() === 'signedIn';
        const payment = pendingPayments().find((entry) => entry.guest || signedIn);
        if (payment) router.navigate(`/payment/${payment.orderId}`);
      });
  }, [ready]);
  return null;
}

/** Tests only. */
export function __resetPaymentObserverForTests(): void {
  looked = false;
}
