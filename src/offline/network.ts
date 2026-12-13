// One app-wide online state (NON_FUNCTIONAL "Network state"): NetInfo's `isConnected &&
// isInternetReachable` feeds TanStack Query's onlineManager, so queries pause offline and stale ones
// refetch when the connection returns. Reachability still being checked (null) counts as online, so
// the banner doesn't flash at start.
// It also notes whether the connection is expensive (NetInfo's isConnectionExpensive: Android's metered
// networks, which is where Data Saver acts, and iOS's cellular and hotspot), so the gallery doesn't
// prefetch there (NON_FUNCTIONAL "Lazy loading"). NetInfo has no Data Saver or Low Data Mode flag of
// its own; this is the closest one.
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

export function isOnline(state: Pick<NetInfoState, 'isConnected' | 'isInternetReachable'>): boolean {
  return state.isConnected === true && state.isInternetReachable !== false;
}

let expensive = false;

/** Notes from a NetInfo state whether the connection costs the customer data (metered, cellular). */
export function noteConnection(state: Pick<NetInfoState, 'details'>): void {
  const details = state.details as { isConnectionExpensive?: boolean } | null;
  expensive = details?.isConnectionExpensive === true;
}

/** True on a metered or cellular connection: nothing is prefetched there. */
export function connectionIsExpensive(): boolean {
  return expensive;
}

let started = false;

/** Connects NetInfo to the query client's online state (once). */
export function startNetworkWatch(): void {
  if (started) return;
  started = true;
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((state) => {
      noteConnection(state);
      setOnline(isOnline(state));
    }),
  );
}

const subscribe = (listener: () => void) => onlineManager.subscribe(listener);
const snapshot = () => onlineManager.isOnline();

/** True while the phone can reach the internet. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
