// A screen's announcements through real navigators (docs/plans/announcements.md rules 2 and 3): a
// notice that appears or changes on a screen out of view (another tab, or under a pushed screen) is
// not said, then or when the screen comes back; once in view, its changes are.
import { act, screen } from '@testing-library/react-native';
import { router, Stack, Tabs, type Href } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { useSyncExternalStore } from 'react';
import { Text } from 'react-native';

import { Screen } from '@/components/Screen';
import { Notice } from '@/components/ui/Notice';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';

const said = watchAnnouncements();

/** The message the first screen shows: changed by the test, whichever screen is in view. */
let message: string | null = null;
const listeners = new Set<() => void>();
const show = async (next: string | null) => {
  await act(async () => {
    message = next;
    listeners.forEach((listener) => listener());
  });
  await settleAnnouncements();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function First() {
  const shown = useSyncExternalStore(subscribe, () => message);
  return <Screen header={<Text>First</Text>}>{shown ? <Notice tone="error">{shown}</Notice> : null}</Screen>;
}
const Second = () => <Screen header={<Text>Second</Text>} />;
/** The second screen's path: a route of these tests only, so not among the app's typed routes. */
const SECOND = '/second' as Href;

beforeEach(() => {
  message = null;
});

test('another tab: a notice that appears there is not said, nor when its tab comes back; then its changes are', async () => {
  // Under expo-router's own root, as the app's tabs are (app/(tabs)/_layout.tsx): the tab bar is the
  // app's own (src/components/TabBar), not needed here.
  await renderRouter(
    {
      // Expo Router 58 draws only the screens a layout declares.
      '(tabs)/_layout': () => (
        <Tabs tabBar={() => null} screenOptions={{ headerShown: false }}>
          <Tabs.Screen name="index" />
          <Tabs.Screen name="second" />
        </Tabs>
      ),
      '(tabs)/index': First,
      '(tabs)/second': Second,
    },
    { initialUrl: '/' },
  );
  await settleAnnouncements();
  await act(async () => router.navigate(SECOND));
  await show('We couldn’t load this page.');
  await act(async () => router.navigate('/'));
  await settleAnnouncements();
  expect(screen.getByText('We couldn’t load this page.')).toBeOnTheScreen();
  expect(said()).toEqual([]);
  await show('Something went wrong on our end.');
  expect(said()).toEqual(['Something went wrong on our end.']);
});

test('under a pushed screen: not said; back on top, a new message is', async () => {
  await renderRouter(
    {
      _layout: () => (
        <Stack>
          <Stack.Screen name="index" />
          <Stack.Screen name="second" />
        </Stack>
      ),
      index: First,
      second: Second,
    },
    { initialUrl: '/' },
  );
  await settleAnnouncements();
  await act(async () => router.push(SECOND));
  await show('We couldn’t load this page.');
  expect(said()).toEqual([]);
  await act(async () => router.back());
  await settleAnnouncements();
  expect(said()).toEqual([]);
  await show(null);
  await show('Something went wrong on our end.');
  expect(said()).toEqual(['Something went wrong on our end.']);
});

test('a notice there at the screen’s first render is not said', async () => {
  message = 'We couldn’t load this page.';
  await renderRouter(
    {
      _layout: () => (
        <Stack>
          <Stack.Screen name="index" />
        </Stack>
      ),
      index: First,
    },
    { initialUrl: '/' },
  );
  await settleAnnouncements();
  expect(screen.getByText('We couldn’t load this page.')).toBeOnTheScreen();
  expect(said()).toEqual([]);
});
