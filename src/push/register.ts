// This phone's registration for order updates (API_CONTRACT §2; NON_FUNCTIONAL "Token lifecycle"):
// - POST /api/push/devices { token, platform, appVersion, guestOrders } at every launch while the
//   switch is on and the permission is granted (the token can change), after a login or a registration
//   (with the customer's bearer token: the device follows that customer's orders), after a guest order
//   (the guest orders this phone placed, each proven by its guest token, at most 20), when Android
//   rolls the token, and when the phone is back online after a registration that didn't go through;
// - DELETE /api/push/devices/{token} on logout (before the session ends) and when the switch is turned
//   off. Offline, it is kept and sent before anything else once the server answers;
// - a closed account: the server has already removed every device of it; the phone forgets its token.
// Failures are silent (the customer still sees every order's state on opening it) and tried again
// later. The token is kept in the secure store, and only masked in logs and reports (src/push/token.ts).
import { onlineManager } from '@tanstack/react-query';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { api, authApi, call } from '@/api/client';
import { ApiError } from '@/api/errors';
import { APP_VERSION } from '@/api/http';
import { listGuestOrders, loadSession, sessionStatus, subscribeSession } from '@/auth/session';
import { env } from '@/config/env';
import { ensureChannel, permissionState } from '@/push/permission';
import { pushEnabled } from '@/push/settings';
import { maskedPushToken, validPushToken, withoutPushTokens } from '@/push/token';

const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
/** The token last registered with the server. */
const TOKEN_KEY = 'push.token';
/** A token still to unsubscribe (the DELETE didn't reach the server yet). */
const PENDING_KEY = 'push.pendingDelete';

const APP_VERSION_PATTERN = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

export type SyncReason = 'launch' | 'login' | 'guest-order' | 'token' | 'online' | 'switch';
export type SyncResult = 'registered' | 'off' | 'no-permission' | 'no-token' | 'failed';

const devConsole = __DEV__ && process.env.NODE_ENV !== 'test';
const note = (text: string) => {
  if (devConsole) console.log(`[push] ${withoutPushTokens(text)}`);
};

let running: Promise<SyncResult> | null = null;
let again = false;
/** The last registration didn't go through: try again when the phone is back online. */
let retryWhenOnline = false;

/**
 * Registers this phone with the server (one run at a time; a call during a run makes it run once more,
 * so a login during the launch's run is registered with the customer's token).
 */
export function syncPush(reason: SyncReason): Promise<SyncResult> {
  note(`sync (${reason})`);
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    let result: SyncResult;
    do {
      again = false;
      result = await registerOnce();
    } while (again);
    return result;
  })().finally(() => {
    running = null;
  });
  return running;
}

async function registerOnce(): Promise<SyncResult> {
  // A token turned off earlier goes first, so it can't undo a registration made after it.
  if (!(await sendPendingUnsubscribe())) return failed();
  if (!pushEnabled()) return 'off';
  if ((await permissionState()) !== 'granted') return 'no-permission';
  const token = await expoPushToken();
  if (!token) return failed('no-token');

  const guestOrders = await listGuestOrders();
  const body = {
    token,
    platform: Platform.OS === 'ios' ? ('ios' as const) : ('android' as const),
    ...(APP_VERSION_PATTERN.test(APP_VERSION) ? { appVersion: APP_VERSION } : {}),
    ...(guestOrders.length > 0 ? { guestOrders } : {}),
  };
  const signedIn = (await loadSession()) !== null;
  try {
    await call((signedIn ? authApi : api).POST('/api/push/devices', { body }));
  } catch (error) {
    // A session the server refused (expired, or the account closed) has been ended by the client: this
    // phone is registered again without it.
    if (signedIn && error instanceof ApiError && error.status === 401 && sessionStatus() === 'signedOut') again = true;
    note(`registering ${maskedPushToken(token)} failed: ${error instanceof Error ? error.message : String(error)}`);
    return failed();
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token, OPTIONS);
  retryWhenOnline = false;
  note(`${maskedPushToken(token)} registered (${signedIn ? 'a customer' : 'no customer'}, ${guestOrders.length} guest orders)`);
  return 'registered';
}

function failed(result: SyncResult = 'failed'): SyncResult {
  retryWhenOnline = true;
  return result;
}

/** The phone's Expo push token, or null (no connection, no Google Play services, no FCM in this build). */
async function expoPushToken(): Promise<string | null> {
  // Development builds only: a stand-in token for the test stack's push mock (README "Check M5").
  if (env.pushTestToken) return env.pushTestToken;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  try {
    await ensureChannel();
    const { data } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    return validPushToken(data) ? data : null;
  } catch (error) {
    note(`no push token: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

/** Sends a DELETE that hasn't reached the server yet; true when there is none left. */
async function sendPendingUnsubscribe(): Promise<boolean> {
  const token = await SecureStore.getItemAsync(PENDING_KEY, OPTIONS);
  if (!token) return true;
  try {
    await call(api.DELETE('/api/push/devices/{token}', { params: { path: { token } } }));
  } catch (error) {
    note(`unsubscribing ${maskedPushToken(token)} failed: ${error instanceof Error ? error.message : String(error)}`);
    retryWhenOnline = true;
    return false;
  }
  await SecureStore.deleteItemAsync(PENDING_KEY, OPTIONS);
  note(`${maskedPushToken(token)} unsubscribed`);
  return true;
}

/**
 * Stops this phone's order updates on the server (logout, the switch turned off). Never throws: offline,
 * the DELETE is kept and sent later. A registration still running is waited for first.
 */
export async function unsubscribePush(): Promise<void> {
  await running?.catch(() => undefined);
  const token = await SecureStore.getItemAsync(TOKEN_KEY, OPTIONS);
  if (!token) return;
  await SecureStore.setItemAsync(PENDING_KEY, token, OPTIONS);
  await SecureStore.deleteItemAsync(TOKEN_KEY, OPTIONS);
  await sendPendingUnsubscribe();
}

/** The account was closed: the server removed its devices; the phone forgets its token. */
export async function forgetPushToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY, OPTIONS);
  await SecureStore.deleteItemAsync(PENDING_KEY, OPTIONS);
}

let started = false;
let stops: (() => void)[] = [];

/** At launch, once: registers, then follows logins, token changes and the connection coming back. */
export async function startPush(): Promise<void> {
  if (started) return;
  started = true;
  await ensureChannel();
  await loadSession();
  let last = sessionStatus();
  const stopSession = subscribeSession(() => {
    const now = sessionStatus();
    if (now === 'signedIn' && last !== 'signedIn') void syncPush('login');
    last = now;
  });
  // Android (FCM) or iOS rolled the device's token. Asking for the Expo token reports the device token
  // here too: only a different one counts, and none while a registration runs.
  let device: string | undefined;
  const tokenWatch = Notifications.addPushTokenListener((token) => {
    const key = JSON.stringify(token.data);
    const changed = device !== undefined && key !== device;
    device = key;
    if (changed && !running) void syncPush('token');
  });
  const stopOnline = onlineManager.subscribe((online) => {
    if (online && retryWhenOnline) void syncPush('online');
  });
  stops = [stopSession, () => tokenWatch.remove(), stopOnline];
  await syncPush('launch');
}

/** Tests only. */
export function __resetPushForTests(): void {
  for (const stop of stops.splice(0)) stop();
  running = null;
  again = false;
  retryWhenOnline = false;
  started = false;
}
