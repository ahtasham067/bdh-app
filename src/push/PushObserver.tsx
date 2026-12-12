// Order updates while the app runs (NON_FUNCTIONAL "Notifications"; SCREENS_AND_FLOWS flow 6):
// - a tap opens the order (src/push/routing.ts): from a cold start (the tap that launched the app),
//   from the background and in the foreground, each tap once;
// - in the foreground the push is shown as a banner (with its sound, no badge), and the order's screens
//   are refreshed (Order details, My orders, the confirmation).
// Rendered with the navigator (app/_layout.tsx); a cold start's tap is routed once the root navigator
// is ready (useRootNavigationState has its key), never before.
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { router, useRootNavigationState, type Href } from 'expo-router';
import { useEffect } from 'react';

import { orderIdOf, routeOfResponse } from '@/push/routing';

/** Foreground pushes: shown as a banner and in the list, with the sound, without a badge. */
export function showPushesInForeground(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/** The order the push is about, fetched again where it is shown. */
export function refreshOrder(client: QueryClient, data: unknown): void {
  const id = orderIdOf(data);
  if (!id) return;
  void client.invalidateQueries({ queryKey: ['my-order', id] });
  void client.invalidateQueries({ queryKey: ['order', id] });
  void client.invalidateQueries({ queryKey: ['orders'] });
}

const opened = new Set<string>();

function open(response: Notifications.NotificationResponse): void {
  const id = response.notification.request.identifier;
  if (opened.has(id)) return;
  opened.add(id);
  const path = routeOfResponse(response);
  Notifications.clearLastNotificationResponse();
  if (path !== null) router.navigate(path as Href);
}

export function PushObserver() {
  const client = useQueryClient();
  const ready = Boolean(useRootNavigationState()?.key);
  useEffect(() => {
    if (!ready) return;
    const launchedBy = Notifications.getLastNotificationResponse();
    if (launchedBy) open(launchedBy);
    const taps = Notifications.addNotificationResponseReceivedListener(open);
    const received = Notifications.addNotificationReceivedListener((notification) => refreshOrder(client, notification.request.content.data));
    return () => {
      taps.remove();
      received.remove();
    };
  }, [client, ready]);
  return null;
}

/** Tests only. */
export function __resetPushObserverForTests(): void {
  opened.clear();
}
