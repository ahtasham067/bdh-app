import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import * as Sentry from '@sentry/react-native';
import type { ReactNativeOptions } from '@sentry/react-native';

import { initSentry, scrubTransaction, TRACED_USE_RATE, wrapRoot } from '../sentry';

// A build with a DSN (a made-up one): Sentry is on.
jest.mock('@/config/env', () => ({
  env: { appEnv: 'production', apiBaseUrl: 'https://www.example.com', sentryDsn: 'https://public@example.ingest.sentry.io/1', problems: [] },
}));

const init = Sentry.init as jest.Mock;

beforeAll(() => initSentry());

// What the website's privacy policy says about the app's reports ("Crash reports", docs/plans/sentry-privacy.md).
test('Sentry starts with no personal data, timing data for 1 use in 10 and every hook set', () => {
  expect(init).toHaveBeenCalledTimes(1);
  const options = init.mock.calls[0][0] as ReactNativeOptions & Record<string, unknown>;
  expect(options.sendDefaultPii).toBe(false);
  expect(options.attachScreenshot).toBe(false);
  expect(options.attachViewHierarchy).toBe(false);
  // Sampled per launch, not per trace; no span streaming, which would skip beforeSendTransaction.
  expect(options.tracesSampleRate).toBeUndefined();
  expect(options.traceLifecycle).toBeUndefined();
  expect([0, 1]).toContain(options.tracesSampler?.({} as never));
  expect(TRACED_USE_RATE).toBe(0.1);
  // Nothing that would name spans after a touched label, or record the screen.
  expect(options.enableUserInteractionTracing).toBeUndefined();
  expect(options.replaysSessionSampleRate).toBeUndefined();
  expect(options.replaysOnErrorSampleRate).toBeUndefined();
  expect(options.tracePropagationTargets).toEqual([]);
  expect(options.initialScope).toBeUndefined();
  expect(typeof options.beforeSend).toBe('function');
  expect(typeof options.beforeBreadcrumb).toBe('function');
  const event = { type: 'transaction', spans: [{ span_id: 'a', trace_id: 't', start_timestamp: 1, data: { 'http.query': '?search=ali' } }] } as never;
  expect(options.beforeSendTransaction?.(event, {})).toEqual(scrubTransaction(event));
});

test('the root is wrapped without reading the touched element’s text', () => {
  const wrap = jest.spyOn(Sentry, 'wrap');
  const Root = () => null;
  wrapRoot(Root);
  expect(wrap).toHaveBeenCalledWith(Root, { touchEventBoundaryProps: { extractTextFromChildren: false, enableRageTapDetection: false } });
});

// The policy promises the app's reports never carry the customer number: no code may set a Sentry user.
test('nothing in app/ or src/ sets a Sentry user', () => {
  const root = join(__dirname, '..', '..', '..');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== '__tests__') walk(path);
      } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.(test|d)\.tsx?$/.test(entry.name)) files.push(path);
    }
  };
  walk(join(root, 'app'));
  walk(join(root, 'src'));
  expect(files.length).toBeGreaterThan(50);
  const offenders = files.filter((file) => /\bsetUser\s*\(|\binitialScope\b/.test(readFileSync(file, 'utf8')));
  expect(offenders).toEqual([]);
});

// "About 1 in 10 uses": the launch draws once; every later trace of that launch gets the same answer.
test.each([
  [0.05, 1],
  [0.5, 0],
])('a launch that draws %p traces with %p, whatever later draws say', (draw, expected) => {
  jest.isolateModules(() => {
    const random = jest.spyOn(Math, 'random').mockReturnValue(draw);
    const init = (jest.requireMock('@sentry/react-native') as { init: jest.Mock }).init;
    init.mockClear();
    (require('../sentry') as typeof import('../sentry')).initSentry();
    const sampler = (init.mock.calls[0][0] as ReactNativeOptions).tracesSampler as () => number;
    random.mockReturnValue(1 - draw);
    expect(Array.from({ length: 50 }, () => sampler())).toEqual(Array(50).fill(expected));
    random.mockRestore();
  });
});
