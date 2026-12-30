// The app's own root (app/_layout.tsx) at a first launch, with nothing saved: no connection, the shop's
// server down, and a server that answers nonsense. Home opens each time with its words, never a crash
// (docs/release/PLAY_CONSOLE.md "Quality").
import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { act, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { networkDown, reply, serveApi, servedRequests } from '@/test/render';

import HomeScreen from '../../../app/(tabs)/(home)/index';
import * as HomeStack from '../../../app/(tabs)/(home)/_layout';
import TabsLayout from '../../../app/(tabs)/_layout';
import RootLayout from '../../../app/_layout';

const routes = {
  _layout: RootLayout,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/(home)/_layout': HomeStack,
  '(tabs)/(home)/index': HomeScreen,
};

/** The same answer to every call of the API. */
const everything = (answer: unknown) => ({ '/api': answer });

afterEach(async () => {
  await act(async () => onlineManager.setOnline(true));
});

test.each([
  ['no connection', () => serveApi(everything(networkDown)), false],
  ['the server down', () => serveApi(everything(reply(503, {}))), true],
  ['answers that make no sense', () => serveApi(everything('<html>')), true],
])('starts with %s', async (_when, serve, online) => {
  const state = { type: online ? 'wifi' : 'none', isConnected: online, isInternetReachable: online, details: null };
  jest.mocked(NetInfo.fetch).mockResolvedValue(state as never);
  serve();
  await renderRouter(routes, { initialUrl: '/' });
  await act(async () => onlineManager.setOnline(online));
  expect(await screen.findByTestId('header-home', {}, { timeout: 20_000 })).toBeOnTheScreen();
  await act(async () => void (await jest.advanceTimersByTimeAsync(30_000)));
  if (online) expect(servedRequests().length).toBeGreaterThan(0);
  expect(screen.getByTestId('header-home')).toBeOnTheScreen();
});
