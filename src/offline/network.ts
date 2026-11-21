// One app-wide online state (NON_FUNCTIONAL "Network state"): NetInfo's `isConnected &&
// isInternetReachable` feeds TanStack Query's onlineManager, so queries pause offline and stale ones
// refetch when the connection returns. Reachability still being checked (null) counts as online, so
// the banner doesn't flash at start.
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

export function isOnline(state: Pick<NetInfoState, 'isConnected' | 'isInternetReachable'>): boolean {
  return state.isConnected === true && state.isInternetReachable !== false;
}

let started = false;

/** Connects NetInfo to the query client's online state (once). */
export function startNetworkWatch(): void {
  if (started) return;
  started = true;
  onlineManager.setEventListener((setOnline) => NetInfo.addEventListener((state) => setOnline(isOnline(state))));
}

const subscribe = (listener: () => void) => onlineManager.subscribe(listener);
const snapshot = () => onlineManager.isOnline();

/** True while the phone can reach the internet. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
