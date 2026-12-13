// The connection state the app reads from NetInfo: online, and whether data is expensive.
import { focusManager } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { AppState, type AppStateStatus } from 'react-native';

import { prefetchNextPicture } from '@/components/product/Gallery';
import { connectionIsExpensive, isOnline, noteConnection, startNetworkWatch } from '@/offline/network';

const wifi = {
  details: {
    isConnectionExpensive: false,
    ssid: null,
    bssid: null,
    strength: null,
    ipAddress: null,
    subnet: null,
    frequency: null,
    linkSpeed: null,
    rxLinkSpeed: null,
    txLinkSpeed: null,
  },
};
const cellular = { details: { isConnectionExpensive: true, cellularGeneration: null, carrier: null } };

afterEach(() => noteConnection({ details: null }));

test('online needs a connection that reaches the internet; reachability still unknown counts as online', () => {
  expect(isOnline({ isConnected: true, isInternetReachable: true })).toBe(true);
  expect(isOnline({ isConnected: true, isInternetReachable: null })).toBe(true);
  expect(isOnline({ isConnected: true, isInternetReachable: false })).toBe(false);
  expect(isOnline({ isConnected: false, isInternetReachable: null })).toBe(false);
});

test('a metered or cellular connection is expensive; Wi-Fi and no connection are not', () => {
  noteConnection(cellular);
  expect(connectionIsExpensive()).toBe(true);
  noteConnection(wifi);
  expect(connectionIsExpensive()).toBe(false);
  noteConnection({ details: null });
  expect(connectionIsExpensive()).toBe(false);
});

test('the gallery prefetches the next picture at its size, except on an expensive connection', () => {
  const prefetch = jest.spyOn(Image, 'prefetch').mockResolvedValue(true);
  const next = 'https://res.cloudinary.com/demo/image/upload/v1/products/pencil-2.jpg';
  noteConnection(wifi);
  prefetchNextPicture(next, 358);
  expect(prefetch).toHaveBeenCalledTimes(1);
  expect(prefetch.mock.calls[0][0]).toMatch(/\/f_auto,q_auto,c_limit,w_(960|1280)\//);
  noteConnection(cellular);
  prefetchNextPicture(next, 358);
  prefetchNextPicture(undefined, 358);
  expect(prefetch).toHaveBeenCalledTimes(1);
  prefetch.mockRestore();
});

test('coming back to the app counts as focus, so stale and failed queries load again', () => {
  const addListener = jest.spyOn(AppState, 'addEventListener');
  startNetworkWatch();
  const onChange = addListener.mock.calls.filter(([type]) => type === 'change').at(-1)?.[1] as (state: AppStateStatus) => void;
  onChange('background');
  expect(focusManager.isFocused()).toBe(false);
  onChange('active');
  expect(focusManager.isFocused()).toBe(true);
  addListener.mockRestore();
});
