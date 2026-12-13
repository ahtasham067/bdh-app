import * as Sentry from '@sentry/react-native';
import { onlineManager } from '@tanstack/react-query';

import { ApiError, NetworkError, UnexpectedResponseError } from '@/api/errors';

import { initSentry, reportLoadFailure, updateTags } from '../sentry';

// A build with a DSN (a made-up one): Sentry is on.
jest.mock('@/config/env', () => ({
  env: { appEnv: 'development', apiBaseUrl: 'http://127.0.0.1:3100', sentryDsn: 'https://public@example.ingest.sentry.io/1', problems: [] },
}));

const capture = Sentry.captureMessage as jest.Mock;

beforeAll(() => initSentry());
beforeEach(() => capture.mockClear());
afterEach(() => onlineManager.setOnline(true));

test('the server’s faults reach Sentry, with the kind and the screen family only', () => {
  reportLoadFailure(new NetworkError('offline'), 'list');
  reportLoadFailure(new ApiError({ status: 500, path: '/api/products', body: { phone: '03001234567' } }), 'list');
  reportLoadFailure(new UnexpectedResponseError('/api/products', 'no products list'), 'list');
  expect(capture.mock.calls.map(([message]) => message)).toEqual([
    'Load failed (unreachable): list',
    'Load failed (server): list',
    'Load failed (unexpected): list',
  ]);
  expect(capture.mock.calls[1][1]).toMatchObject({ level: 'warning', tags: { kind: 'server', family: 'list', status: '500' } });
  expect(JSON.stringify(capture.mock.calls)).not.toContain('03001234567');
});

test('an offline phone and a refusal the customer reads are not reported', () => {
  onlineManager.setOnline(false);
  reportLoadFailure(new NetworkError('offline'), 'list');
  onlineManager.setOnline(true);
  reportLoadFailure(new ApiError({ status: 404, path: '/api/products/x', body: null }), 'product');
  expect(capture).not.toHaveBeenCalled();
});

test('a build with a DSN tags every report with the JavaScript it runs (EAS Update)', () => {
  expect(Sentry.setTags).toHaveBeenCalledWith(updateTags());
});
