import { createStore, type StoreDeps } from '../kv';

jest.mock('@/observability/sentry', () => ({ reportError: jest.fn() }));
const { reportError } = jest.requireMock('@/observability/sentry') as { reportError: jest.Mock };

function fakeMmkv() {
  const data = new Map<string, string>();
  return {
    data,
    createMMKV: () => ({
      getString: (key: string) => data.get(key),
      set: (key: string, value: string) => void data.set(key, value),
      remove: (key: string) => data.delete(key),
    }),
  };
}

// A store that can't open MMKV at start tries once more after 2 s (src/storage/kv.ts). On fake timers, and
// cleared after each test, that retry can't outlive its test and keep the Jest worker from exiting.
beforeEach(() => {
  jest.useFakeTimers();
  reportError.mockReset();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('uses MMKV when Nitro is ready', () => {
  const mmkv = fakeMmkv();
  const store = createStore('t1', { nitroReady: () => true, load: () => mmkv });
  store.set('k', 'v');
  expect(mmkv.data.get('k')).toBe('v');
  expect(store.status()).toEqual({ kind: 'mmkv' });
});

test('keeps values in memory, without loading MMKV, while Nitro is not ready', () => {
  const load = jest.fn();
  const store = createStore('t2', { nitroReady: () => false, load } as unknown as StoreDeps);
  store.set('k', 'v');
  expect(store.getString('k')).toBe('v');
  expect(load).not.toHaveBeenCalled();
  expect(store.status()).toMatchObject({ kind: 'memory' });
});

test('reports a failing MMKV once and keeps working in memory', () => {
  const store = createStore('t3', {
    nitroReady: () => true,
    load: () => {
      throw new Error('Failed to get NitroModules', { cause: new Error("'NitroModules' could not be found") });
    },
  });
  store.set('k', 'v');
  store.retry();
  expect(store.getString('k')).toBe('v');
  expect(reportError).toHaveBeenCalledTimes(1);
  expect(store.status()).toEqual({ kind: 'memory', reason: "'NitroModules' could not be found" });
});

test('when MMKV opens late, memory writes are merged in and subscribers hear it', () => {
  const mmkv = fakeMmkv();
  mmkv.data.set('saved', 'old');
  mmkv.data.set('merged', 'a');
  let ready = false;
  const store = createStore('t4', { nitroReady: () => ready, load: () => mmkv });
  store.setMerge('merged', (stored, memory) => `${stored}+${memory}`);
  store.set('saved', 'new');
  store.set('merged', 'b');
  store.set('fresh', 'x');
  const listener = jest.fn();
  store.subscribe(listener);

  ready = true;
  expect(store.retry()).toBe(true);
  expect(Object.fromEntries(mmkv.data)).toEqual({ saved: 'old', merged: 'a+b', fresh: 'x' });
  expect(listener).toHaveBeenCalledTimes(1);
  expect(store.status()).toEqual({ kind: 'mmkv' });
});

test('a store that can’t open at start tries once more after 2 s, and opens MMKV if Nitro is ready by then', () => {
  const mmkv = fakeMmkv();
  let ready = false;
  const store = createStore('t5', { nitroReady: () => ready, load: () => mmkv });
  store.set('cart', '[1]');
  ready = true;
  jest.advanceTimersByTime(1999);
  expect(store.status()).toMatchObject({ kind: 'memory' });
  jest.advanceTimersByTime(1);
  expect(store.status()).toEqual({ kind: 'mmkv' });
  // What was kept in memory meanwhile is in MMKV now.
  expect(mmkv.data.get('cart')).toBe('[1]');
});

test('Nitro still not ready after 2 s: the store stays in memory and doesn’t keep trying on its own', () => {
  const nitroReady = jest.fn(() => false);
  const store = createStore('t6', { nitroReady, load: () => fakeMmkv() });
  expect(nitroReady).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(2000);
  expect(nitroReady).toHaveBeenCalledTimes(2);
  jest.advanceTimersByTime(60_000);
  expect(nitroReady).toHaveBeenCalledTimes(2);
  expect(jest.getTimerCount()).toBe(0);
  expect(store.status()).toMatchObject({ kind: 'memory' });
});
