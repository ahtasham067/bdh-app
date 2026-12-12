// The notification permission and Android's "Order updates" channel (NON_FUNCTIONAL "Notifications").
// - The channel `order-updates` ("Order updates", importance high) is the one every push names. Android
//   13+ shows no permission prompt until a channel exists, and no token comes without one, so it is
//   created before either.
// - The permission is asked only after a tap: Turn on in the explainer, or the switch in Account →
//   Notifications. Never on first launch, never again automatically after a no.
// - iOS is asked without the badge: the pushes never set one.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const CHANNEL_ID = 'order-updates';

/**
 * granted: pushes can be shown; undetermined: never asked; denied: said no, the system may ask again;
 * blocked: the system won't ask again (only the phone's settings can turn them on).
 */
export type PermissionState = 'granted' | 'undetermined' | 'denied' | 'blocked';

/** Creates (or keeps) the Android channel; nothing on iOS. Never throws. */
export async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    // eslint-disable-next-line import/namespace -- exported through `export *` from a .types file the rule can't follow
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, { name: 'Order updates', importance: Notifications.AndroidImportance.HIGH });
  } catch {
    // The channel is created again at the next launch or ask.
  }
}

export function permissionStateOf(status: Notifications.NotificationPermissionsStatus): PermissionState {
  // iOS: its own status is the one to read (provisional and ephemeral deliver too); a "no" is final.
  if (Platform.OS === 'ios' && status.ios) {
    const ios = status.ios.status;
    // eslint-disable-next-line import/namespace -- exported through `export *` from a .types file the rule can't follow
    const { AUTHORIZED, PROVISIONAL, EPHEMERAL, NOT_DETERMINED } = Notifications.IosAuthorizationStatus;
    if (ios === AUTHORIZED || ios === PROVISIONAL || ios === EPHEMERAL) return 'granted';
    return ios === NOT_DETERMINED ? 'undetermined' : 'blocked';
  }
  if (status.granted) return 'granted';
  if (!status.canAskAgain) return 'blocked';
  return status.status === 'denied' ? 'denied' : 'undetermined';
}

/** The permission as it is now (no prompt). Unknown counts as undetermined. */
export async function permissionState(): Promise<PermissionState> {
  try {
    return permissionStateOf(await Notifications.getPermissionsAsync());
  } catch {
    return 'undetermined';
  }
}

/** Shows the system prompt (when the system still asks) and answers the permission after it. */
export async function askPermission(): Promise<PermissionState> {
  await ensureChannel();
  try {
    return permissionStateOf(await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } }));
  } catch {
    return permissionState();
  }
}
