// The expo-notifications stand-in (jest.setup.ts), typed: the permission it answers, the push token it
// gives, the tap that launched the app, and the listeners, so tests can send a tap, a push or a new
// device token.
import type * as Notifications from 'expo-notifications';

export const PUSH_TOKEN = 'ExponentPushToken[test-phone-0001]';

export interface NotificationsState {
  permission: Record<string, unknown>;
  /** What the system prompt answers (requestPermissionsAsync). */
  answer: Record<string, unknown>;
  token: string;
  tokenError: Error | null;
  last: Notifications.NotificationResponse | null;
}

export interface NotificationsMock {
  __state: NotificationsState;
  __reset: () => void;
  __emitToken: (data: string) => void;
  __emitResponse: (response: Notifications.NotificationResponse) => void;
  __emitReceived: (notification: Notifications.Notification) => void;
  getPermissionsAsync: jest.Mock;
  requestPermissionsAsync: jest.Mock;
  getExpoPushTokenAsync: jest.Mock;
  setNotificationChannelAsync: jest.Mock;
  setNotificationHandler: jest.Mock;
  scheduleNotificationAsync: jest.Mock;
  clearLastNotificationResponse: jest.Mock;
}

export const notifications = () => jest.requireMock('expo-notifications') as NotificationsMock;

export const granted = { status: 'granted', granted: true, canAskAgain: true, expires: 'never' } as const;
export const undetermined = { status: 'undetermined', granted: false, canAskAgain: true, expires: 'never' } as const;
export const denied = { status: 'denied', granted: false, canAskAgain: true, expires: 'never' } as const;
export const blocked = { status: 'denied', granted: false, canAskAgain: false, expires: 'never' } as const;

/** A push as the server sends it (API_CONTRACT §2): its text and data { orderId, url }. */
export function pushNotification(body: string, data: Record<string, unknown>, identifier = `push-${Math.random()}`): Notifications.Notification {
  return {
    date: Date.now(),
    request: { identifier, content: { title: null, subtitle: null, body, data, sound: 'default' }, trigger: null },
  } as unknown as Notifications.Notification;
}

/** A tap on a push (or on one of its action buttons). */
export function tapOn(
  notification: Notifications.Notification,
  actionIdentifier = 'expo.modules.notifications.actions.DEFAULT',
): Notifications.NotificationResponse {
  return { notification, actionIdentifier } as Notifications.NotificationResponse;
}
