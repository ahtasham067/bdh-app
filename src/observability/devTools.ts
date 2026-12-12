// Two entries in the development build's menu (shake the phone, or `m` in the Metro terminal), for
// checking a build without adding anything to the app's screens:
// - "Check API connection": GET /api/health against EXPO_PUBLIC_API_BASE_URL;
// - "Check saved data": whether the query cache is on MMKV or fell back to memory (and why);
// - "Send Sentry test error": proves that crash alerts reach the owner's inbox (M1 acceptance);
// - "Show a sample order push in 8 s": a local notification with an order update's data (the newest of
//   My orders, or else the newest guest order placed on this phone), so taps can be checked from the
//   background or a cold start (put the app away, or swipe it away, then tap) before Firebase is set up.
// Development builds only; release builds have no developer menu.
import * as Notifications from 'expo-notifications';
import { Alert } from 'react-native';

import { api, call } from '@/api/client';
import { userMessage } from '@/api/errors';
import { fetchOrders } from '@/api/orders';
import { listGuestOrders, sessionStatus } from '@/auth/session';
import { env } from '@/config/env';
import { CHANNEL_ID } from '@/push/permission';
import { storageStatus } from '@/storage/kv';
import { sendTestError, sentryEnabled } from '@/observability/sentry';

async function checkApi(): Promise<void> {
  const where = env.apiBaseUrl ?? '(EXPO_PUBLIC_API_BASE_URL not set)';
  try {
    const health = await call(api.GET('/api/health'));
    Alert.alert('API connection', `${where}\n\nAnswer: ${health.status ?? 'ok'}`);
  } catch (error) {
    Alert.alert('API connection', `${where}\n\n${userMessage(error, { action: 'reach the shop' })}`);
  }
}

function checkSavedData(): void {
  const status = storageStatus();
  const text = status.kind === 'mmkv' ? 'MMKV is working: the cache can be kept between launches.' : `Memory only (MMKV failed).\n\n${status.reason}`;
  console.log(`Saved data check: ${text}`);
  Alert.alert('Saved data', text);
}

function sentryTest(): void {
  if (!sentryEnabled()) {
    Alert.alert('Sentry', 'Sentry is off in this build: EXPO_PUBLIC_SENTRY_DSN is not set.');
    return;
  }
  const id = sendTestError();
  Alert.alert('Sentry', `Test error sent${id ? ` (${id.slice(0, 8)})` : ''}. Its alert email should arrive within a few minutes.`);
}

/** The order a sample push is about, with the link the server would send. */
async function sampleOrder(): Promise<{ orderId: string; url: string } | null> {
  if (sessionStatus() === 'signedIn') {
    const newest = (await fetchOrders(1).catch(() => null))?.orders[0];
    if (newest) return { orderId: String(newest.id), url: `/orders/${newest.id}` };
  }
  const guest = (await listGuestOrders())[0];
  return guest ? { orderId: guest.orderId, url: `/order-confirmation/${guest.orderId}` } : null;
}

async function samplePush(): Promise<void> {
  const order = await sampleOrder();
  if (!order) {
    Alert.alert('Sample order push', 'Place an order first (or log in to one with orders).');
    return;
  }
  await Notifications.scheduleNotificationAsync({
    content: { body: `Order #${order.orderId} is on the way.`, data: order, sound: 'default' },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 8, channelId: CHANNEL_ID },
  });
  console.log(`Sample order push for order ${order.orderId} (${order.url}) in 8 s.`);
}

export async function registerDevTools(): Promise<void> {
  if (!__DEV__) return;
  try {
    const { registerDevMenuItems } = await import('expo-dev-client');
    await registerDevMenuItems([
      { name: 'Check API connection', callback: () => void checkApi(), shouldCollapse: true },
      { name: 'Check saved data', callback: checkSavedData, shouldCollapse: true },
      { name: 'Send Sentry test error', callback: sentryTest, shouldCollapse: true },
      { name: 'Show a sample order push in 8 s', callback: () => void samplePush(), shouldCollapse: true },
    ]);
  } catch {
    // Not a development build (no developer menu): nothing to add.
  }
}
