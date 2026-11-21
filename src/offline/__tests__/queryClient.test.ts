import type { PersistedClient } from '@tanstack/react-query-persist-client';

import { ApiError } from '@/api/errors';
import { NetworkError } from '@/api/http';
import { createQueryClient, openCacheStorage, retryDelay, serializeWithinCap, shouldPersist } from '../queryClient';
import { isOnline } from '../network';

jest.mock('@/observability/sentry', () => ({ reportError: jest.fn() }));
const { reportError } = jest.requireMock('@/observability/sentry') as { reportError: jest.Mock };

const query = (key: string, dataUpdatedAt: number, size: number) =>
  ({
    queryKey: [key],
    queryHash: key,
    state: { status: 'success', dataUpdatedAt, data: 'x'.repeat(size) },
  }) as unknown as PersistedClient['clientState']['queries'][number];

const client = (queries: PersistedClient['clientState']['queries']): PersistedClient => ({
  timestamp: 1,
  buster: '1',
  clientState: { mutations: [], queries },
});

test('the saved cache drops its oldest queries until it fits the cap', () => {
  const text = serializeWithinCap(client([query('new', 3, 400), query('old', 1, 400), query('mid', 2, 400)]), 1300);
  expect(JSON.parse(text).clientState.queries.map((item: { queryHash: string }) => item.queryHash)).toEqual(['mid', 'new']);
  expect(serializeWithinCap(client([query('small', 1, 10)]), 1000)).toContain('small');
});

test('only allow-listed, successful queries are saved (none yet in M1)', () => {
  expect(shouldPersist({ queryKey: ['categories'], state: { status: 'success' } } as never)).toBe(false);
});

test('GETs retry twice with backoff, only when trying again can help', () => {
  const retry = createQueryClient().getDefaultOptions().queries?.retry as (count: number, error: unknown) => boolean;
  expect(retry(0, new NetworkError('offline'))).toBe(true);
  expect(retry(1, new ApiError({ status: 502, path: '/', body: null }))).toBe(true);
  expect(retry(2, new NetworkError('offline'))).toBe(false);
  expect(retry(0, new ApiError({ status: 429, path: '/', body: null }))).toBe(false);
  expect(retry(0, new ApiError({ status: 404, path: '/', body: null }))).toBe(false);
  expect([retryDelay(0), retryDelay(1)]).toEqual([1000, 3000]);
  expect(createQueryClient().getDefaultOptions().mutations?.retry).toBe(false);
});

test('online means connected and not known to be unreachable', () => {
  expect(isOnline({ isConnected: true, isInternetReachable: true })).toBe(true);
  expect(isOnline({ isConnected: true, isInternetReachable: null })).toBe(true);
  expect(isOnline({ isConnected: true, isInternetReachable: false })).toBe(false);
  expect(isOnline({ isConnected: false, isInternetReachable: null })).toBe(false);
});

test('when MMKV cannot start, the cache falls back to memory and the failure is reported', () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
  const storage = openCacheStorage(() => {
    throw new Error('Failed to get NitroModules');
  });
  storage.setItem('k', 'v');
  expect(storage.getItem('k')).toBe('v');
  storage.removeItem('k');
  expect(storage.getItem('k')).toBeNull();
  expect(reportError).toHaveBeenCalledWith(expect.any(Error), 'cache-storage');
  consoleError.mockRestore();
});
