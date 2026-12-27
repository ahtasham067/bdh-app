// "We can't reach the shop right now": which failures mark the shop unreachable, what clears it, and
// the banner and its one announcement however many screens show it.
import { act, render, screen } from '@testing-library/react-native';
import { CancelledError, dehydrate, hydrate, onlineManager, QueryClient } from '@tanstack/react-query';
import { AccessibilityInfo, View } from 'react-native';

import { markScreenReady } from '@/a11y/announce';
import { ApiError, ConfigError, NetworkError, UnexpectedResponseError } from '@/api/errors';
import { OfflineBanner } from '@/components/OfflineBanner';
import { createQueryClient } from '@/offline/queryClient';
import {
  __resetReachabilityForTests,
  connectionNotice,
  noteLoadFailure,
  noteLoadSuccess,
  OFFLINE_MESSAGE,
  shopUnreachable,
  UNREACHABLE_MESSAGE,
  watchConnectionNotices,
} from '@/offline/reachability';

const QUEUED = { queue: true };
const apiError = (status: number) => new ApiError({ status, path: '/api/products', body: { error: 'No' } });
const abortError = () => Object.assign(new Error('Aborted'), { name: 'AbortError' });

let announce: jest.SpyInstance;
const clients: QueryClient[] = [];

beforeEach(() => {
  onlineManager.setOnline(true);
  __resetReachabilityForTests();
  announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => undefined);
});
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
  __resetReachabilityForTests();
  onlineManager.setOnline(true);
  announce.mockRestore();
});

const appClient = () => {
  const client = createQueryClient();
  clients.push(client);
  return client;
};

describe('what marks the shop unreachable', () => {
  test.each([
    ['no answer on a working connection (a host that is down or unknown)', new NetworkError('offline')],
    ['no answer within 15 s', new NetworkError('timeout')],
    ['a proxy’s 502', apiError(502)],
    ['a proxy’s 503', apiError(503)],
    ['a proxy’s 504', apiError(504)],
  ])('%s', (_, error) => {
    noteLoadFailure(error);
    expect(shopUnreachable()).toBe(true);
  });

  test.each([
    ['a cancelled load', new CancelledError()],
    ['a refetch replaced by a newer one', new CancelledError({ silent: true })],
    ['an aborted fetch', abortError()],
    ['no API address in the build', new ConfigError('EXPO_PUBLIC_API_BASE_URL is not set.')],
  ])('%s changes nothing', (_, error) => {
    noteLoadFailure(error);
    expect(shopUnreachable()).toBe(false);
    noteLoadFailure(apiError(503));
    noteLoadFailure(error);
    expect(shopUnreachable()).toBe(true);
  });

  test.each([
    ['a refusal (400)', apiError(400)],
    ['an unknown host’s 404', apiError(404)],
    ['too many requests (429)', apiError(429)],
    ['a server fault (500)', apiError(500)],
    ['an answer the app can’t read', new UnexpectedResponseError('/api/products', 'not JSON')],
  ])('%s is an answer: it never marks it, and clears it', (_, error) => {
    noteLoadFailure(error);
    expect(shopUnreachable()).toBe(false);
    noteLoadFailure(apiError(503));
    noteLoadFailure(error);
    expect(shopUnreachable()).toBe(false);
  });

  test('nothing while the phone is offline (the offline notice says it)', () => {
    onlineManager.setOnline(false);
    noteLoadFailure(new NetworkError('offline'));
    noteLoadFailure(apiError(503));
    expect(shopUnreachable()).toBe(false);
  });

  test('the next answer clears it', () => {
    noteLoadFailure(apiError(504));
    noteLoadSuccess();
    expect(shopUnreachable()).toBe(false);
  });

  test('going offline clears it, so it doesn’t show again when the connection is back', () => {
    watchConnectionNotices();
    noteLoadFailure(new NetworkError('timeout'));
    onlineManager.setOnline(false);
    expect(shopUnreachable()).toBe(false);
    onlineManager.setOnline(true);
    expect(connectionNotice()).toBeNull();
  });
});

describe('the app’s query cache feeds it', () => {
  test('a load that fails after its retries marks it; the next load that answers clears it', async () => {
    const client = appClient();
    await expect(
      client.fetchQuery({ queryKey: ['products', 'a'], queryFn: () => Promise.reject(new NetworkError('offline')), retry: false }),
    ).rejects.toBeInstanceOf(NetworkError);
    expect(shopUnreachable()).toBe(true);
    await client.fetchQuery({ queryKey: ['categories'], queryFn: async () => [] });
    expect(shopUnreachable()).toBe(false);
  });

  test('a refusal or a server fault is an answer: it clears it', async () => {
    const client = appClient();
    noteLoadFailure(apiError(502));
    await expect(client.fetchQuery({ queryKey: ['product', 'x'], queryFn: () => Promise.reject(apiError(404)) })).rejects.toBeInstanceOf(ApiError);
    expect(shopUnreachable()).toBe(false);
    noteLoadFailure(apiError(502));
    await expect(client.fetchQuery({ queryKey: ['product', 'y'], queryFn: () => Promise.reject(apiError(500)), retry: false })).rejects.toBeInstanceOf(
      ApiError,
    );
    expect(shopUnreachable()).toBe(false);
  });

  test('a cancelled load doesn’t mark it', async () => {
    const client = appClient();
    const slow = ({ signal }: { signal: AbortSignal }) => new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(abortError())));
    const outcome = client.fetchQuery({ queryKey: ['products', 'slow'], queryFn: slow }).catch((error: unknown) => error);
    await act(async () => client.cancelQueries({ queryKey: ['products', 'slow'] }));
    expect(await outcome).toBeInstanceOf(CancelledError);
    expect(shopUnreachable()).toBe(false);
  });

  test('restoring the saved cache and writing to it change nothing; a failing refetch after it marks it', async () => {
    const saved = new QueryClient();
    saved.setQueryData(['categories'], [{ id: 1, name: 'Pens' }]);
    const client = appClient();

    noteLoadFailure(apiError(503));
    hydrate(client, dehydrate(saved));
    client.setQueryData(['products', 'cart'], []);
    expect(shopUnreachable()).toBe(true);

    noteLoadSuccess();
    hydrate(client, dehydrate(saved));
    expect(shopUnreachable()).toBe(false);
    await expect(
      client.fetchQuery({ queryKey: ['categories'], queryFn: () => Promise.reject(new NetworkError('timeout')), retry: false, staleTime: 0 }),
    ).rejects.toBeInstanceOf(NetworkError);
    expect(shopUnreachable()).toBe(true);
    saved.clear();
  });
});

describe('the banner', () => {
  const twoScreens = () => (
    <View>
      <OfflineBanner />
      <OfflineBanner />
    </View>
  );

  test('offline, unreachable, or nothing', async () => {
    await render(<OfflineBanner />);
    expect(screen.queryByRole('alert')).toBeNull();

    await act(async () => noteLoadFailure(apiError(502)));
    expect(screen.getByRole('alert')).toHaveTextContent(UNREACHABLE_MESSAGE);
    expect(screen.getByTestId('unreachable-banner')).toBeOnTheScreen();

    await act(async () => onlineManager.setOnline(false));
    expect(screen.getByRole('alert')).toHaveTextContent(OFFLINE_MESSAGE);
    expect(screen.getByTestId('offline-banner')).toBeOnTheScreen();

    await act(async () => onlineManager.setOnline(true));
    await act(async () => noteLoadSuccess());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('each new notice is announced once, however many screens show it', async () => {
    watchConnectionNotices();
    await render(twoScreens());

    await act(async () => noteLoadFailure(new NetworkError('offline')));
    expect(screen.getAllByText(UNREACHABLE_MESSAGE)).toHaveLength(2);
    // Another failure while the notice shows says nothing new.
    await act(async () => noteLoadFailure(apiError(503)));
    expect(announce.mock.calls).toEqual([[UNREACHABLE_MESSAGE, QUEUED]]);

    await act(async () => onlineManager.setOnline(false));
    expect(screen.getAllByText(OFFLINE_MESSAGE)).toHaveLength(2);
    expect(announce.mock.calls).toEqual([
      [UNREACHABLE_MESSAGE, QUEUED],
      [OFFLINE_MESSAGE, QUEUED],
    ]);

    await act(async () => onlineManager.setOnline(true));
    expect(screen.queryByRole('alert')).toBeNull();
    await act(async () => onlineManager.setOnline(false));
    expect(announce).toHaveBeenCalledTimes(3);
  });

  test('launched offline: nothing is said until a screen shows the banner, then once', async () => {
    watchConnectionNotices();
    await act(async () => onlineManager.setOnline(false));
    expect(announce).not.toHaveBeenCalled();
    await render(twoScreens());
    expect(announce.mock.calls).toEqual([[OFFLINE_MESSAGE, QUEUED]]);
  });

  test('a notice that went while no banner was shown is said again when it comes back', async () => {
    watchConnectionNotices();
    await render(<OfflineBanner />);
    await act(async () => onlineManager.setOnline(false));
    await screen.unmount();
    await act(async () => onlineManager.setOnline(true));
    await act(async () => onlineManager.setOnline(false));
    await render(<OfflineBanner />);
    expect(announce.mock.calls).toEqual([
      [OFFLINE_MESSAGE, QUEUED],
      [OFFLINE_MESSAGE, QUEUED],
    ]);
  });

  test('under the native splash nothing is said; once it has gone, a notice still showing is said once', async () => {
    __resetReachabilityForTests({ splashGone: false });
    watchConnectionNotices();
    await act(async () => onlineManager.setOnline(false));
    await render(twoScreens());
    expect(announce).not.toHaveBeenCalled();
    await act(async () => markScreenReady());
    markScreenReady();
    expect(announce.mock.calls).toEqual([[OFFLINE_MESSAGE, QUEUED]]);
  });

  test('a notice gone before the splash has gone is never said', async () => {
    __resetReachabilityForTests({ splashGone: false });
    watchConnectionNotices();
    await render(<OfflineBanner />);
    await act(async () => onlineManager.setOnline(false));
    await act(async () => onlineManager.setOnline(true));
    await act(async () => markScreenReady());
    expect(announce).not.toHaveBeenCalled();
  });

  test('watching twice is harmless', async () => {
    watchConnectionNotices();
    watchConnectionNotices();
    await render(<OfflineBanner />);
    await act(async () => onlineManager.setOnline(false));
    expect(announce).toHaveBeenCalledTimes(1);
  });
});
