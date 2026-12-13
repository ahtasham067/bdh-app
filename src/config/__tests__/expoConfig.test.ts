// The native configuration for order updates (app.config.ts): the expo-notifications plugin with the
// status-bar icon, the navy tint and the channel every push names; Firebase's file only when the EAS
// build has it (no other Firebase SDK).
import type { ExpoConfig } from 'expo/config';

import { colors } from '@/theme/tokens';

function config(env: Record<string, string | undefined> = {}): ExpoConfig {
  const saved = { ...process.env };
  Object.assign(process.env, env);
  for (const [name, value] of Object.entries(env)) if (value === undefined) delete process.env[name];
  try {
    let make: (context: { config: Partial<ExpoConfig> }) => ExpoConfig = () => ({}) as ExpoConfig;
    jest.isolateModules(() => {
      make = (require('../../../app.config') as { default: typeof make }).default;
    });
    return make({ config: {} });
  } finally {
    process.env = saved;
  }
}

const plugin = (expo: ExpoConfig, name: string) =>
  (expo.plugins ?? []).find((entry) => (Array.isArray(entry) ? entry[0] : entry) === name) as [string, Record<string, unknown>] | undefined;

test('expo-notifications: the icon, the navy tint and the order updates channel', () => {
  const [, options] = plugin(config(), 'expo-notifications')!;
  expect(options).toEqual({ icon: './assets/notification-icon.png', color: colors.navy, defaultChannel: 'order-updates' });
});

test('Firebase’s google-services.json only from the EAS file variable, and no Firebase plugin', () => {
  expect(config({ GOOGLE_SERVICES_JSON: undefined }).android?.googleServicesFile).toBeUndefined();
  expect(config({ GOOGLE_SERVICES_JSON: '/home/expo/workingdir/google-services.json' }).android?.googleServicesFile).toBe(
    '/home/expo/workingdir/google-services.json',
  );
  const names = (config().plugins ?? []).map((entry) => (Array.isArray(entry) ? entry[0] : entry));
  expect(names.filter((name) => String(name).includes('firebase'))).toEqual([]);
});

describe('release builds refuse an unsafe or missing site address', () => {
  test.each(['preview', 'production'])('%s: no address, or an http one, stops the build', (appEnv) => {
    expect(() => config({ EXPO_PUBLIC_APP_ENV: appEnv, EXPO_PUBLIC_API_BASE_URL: undefined })).toThrow(/must be an https address for/);
    expect(() => config({ EXPO_PUBLIC_APP_ENV: appEnv, EXPO_PUBLIC_API_BASE_URL: '  ' })).toThrow(/must be an https address for/);
    expect(() => config({ EXPO_PUBLIC_APP_ENV: appEnv, EXPO_PUBLIC_API_BASE_URL: 'http://www.example.com' })).toThrow(/EAS environment variable of the "/);
    expect(config({ EXPO_PUBLIC_APP_ENV: appEnv, EXPO_PUBLIC_API_BASE_URL: 'https://www.example.com' }).name).toBe('BDH');
  });

  test.each(['preview', 'production'])('%s: the website’s address is optional, but https and without a path when set', (appEnv) => {
    const api = { EXPO_PUBLIC_APP_ENV: appEnv, EXPO_PUBLIC_API_BASE_URL: 'https://api.example.com' };
    expect(config({ ...api, EXPO_PUBLIC_SITE_URL: undefined }).name).toBe('BDH');
    expect(config({ ...api, EXPO_PUBLIC_SITE_URL: ' ' }).name).toBe('BDH');
    expect(config({ ...api, EXPO_PUBLIC_SITE_URL: 'https://www.example.com/' }).name).toBe('BDH');
    expect(() => config({ ...api, EXPO_PUBLIC_SITE_URL: 'http://www.example.com' })).toThrow(/EXPO_PUBLIC_SITE_URL must be an https address/);
    expect(() => config({ ...api, EXPO_PUBLIC_SITE_URL: 'https://www.example.com/shop' })).toThrow(/EXPO_PUBLIC_SITE_URL must be an https address/);
  });

  test('development may use the local test stack over http', () => {
    expect(config({ EXPO_PUBLIC_APP_ENV: 'development', EXPO_PUBLIC_API_BASE_URL: 'http://192.168.1.20:3100' }).name).toBe('BDH');
    expect(config({ EXPO_PUBLIC_APP_ENV: 'development', EXPO_PUBLIC_API_BASE_URL: 'http://192.168.1.20:3100', EXPO_PUBLIC_SITE_URL: 'http://x' }).name).toBe(
      'BDH',
    );
  });

  test('an unknown app environment stops the build', () => {
    expect(() => config({ EXPO_PUBLIC_APP_ENV: 'staging' })).toThrow(/must be development, preview or production/);
  });

  test('cleartext HTTP is allowed in development builds only', () => {
    const cleartext = (appEnv: string) =>
      (
        plugin(config({ EXPO_PUBLIC_APP_ENV: appEnv, EXPO_PUBLIC_API_BASE_URL: 'https://www.example.com' }), 'expo-build-properties')![1].android as {
          usesCleartextTraffic: boolean;
        }
      ).usesCleartextTraffic;
    expect(cleartext('development')).toBe(true);
    expect(cleartext('preview')).toBe(false);
    expect(cleartext('production')).toBe(false);
  });
});

test('EAS Update: the project’s update URL and the fingerprint runtime version', () => {
  const expo = config();
  expect(expo.updates).toEqual({ url: `https://u.expo.dev/${expo.extra?.eas?.projectId}` });
  expect(expo.runtimeVersion).toEqual({ policy: 'fingerprint' });
});
