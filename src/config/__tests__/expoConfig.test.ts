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
