// Where a tapped order update opens (API_CONTRACT §2; SCREENS_AND_FLOWS flow 6): every push carries
// data { orderId, url }, where url is the website's path of the order:
// - /orders/<id>: a customer's order → Order details (logged out: Log in first, then the order);
// - /order-confirmation/<id>: a guest's order → its confirmation, read with the guest token saved on
//   this phone.
// Anything else (no url, another path, another site) opens Home. Only a tap on the notification itself
// counts (not an action button).
import * as Notifications from 'expo-notifications';

const ORDER_PATH = /^\/(orders|order-confirmation)\/[1-9]\d{0,17}$/;

/** The app's path for a push's data. */
export function routeOf(data: unknown): string {
  const url = data && typeof data === 'object' ? (data as { url?: unknown }).url : undefined;
  return typeof url === 'string' && ORDER_PATH.test(url) ? url : '/';
}

/** The order a push is about, when it names one. */
export function orderIdOf(data: unknown): string | null {
  const id = data && typeof data === 'object' ? (data as { orderId?: unknown }).orderId : undefined;
  const text = typeof id === 'number' ? String(id) : id;
  return typeof text === 'string' && /^[1-9]\d{0,17}$/.test(text) ? text : null;
}

/** The path a tap opens, or null when it wasn't a tap on the notification. */
export function routeOfResponse(response: Notifications.NotificationResponse): string | null {
  if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return null;
  return routeOf(response.notification.request.content.data);
}
