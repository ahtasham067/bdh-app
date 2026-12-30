// The release configuration (app.config.ts, eas.json): permissions only as used, the iOS privacy
// manifest that covers every installed package, app links only once the production host is given,
// and the EAS environments, versions and store tracks.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

import type { ExpoConfig } from 'expo/config';

const ROOT = path.resolve(__dirname, '../../..');

type AppConfigModule = {
  default: (context: { config: Partial<ExpoConfig> }) => ExpoConfig;
  BADGE_PERMISSIONS: string[];
  APP_LINK_PATHS: { path?: string; pathPrefix?: string }[];
  PRIVACY_ACCESSED_APIS: { NSPrivacyAccessedAPIType: string; NSPrivacyAccessedAPITypeReasons: string[] }[];
};

function load(env: Record<string, string | undefined> = {}): { expo: ExpoConfig; module: AppConfigModule } {
  const saved = { ...process.env };
  Object.assign(process.env, env);
  for (const [name, value] of Object.entries(env)) if (value === undefined) delete process.env[name];
  try {
    let module = {} as AppConfigModule;
    jest.isolateModules(() => {
      module = require('../../../app.config') as AppConfigModule;
    });
    return { expo: module.default({ config: {} }), module };
  } finally {
    process.env = saved;
  }
}

const release = (appEnv: string, extra: Record<string, string | undefined> = {}) =>
  load({ EXPO_PUBLIC_APP_ENV: appEnv, EXPO_PUBLIC_API_BASE_URL: 'https://www.example.com', APP_LINKS_HOST: undefined, ...extra }).expo;

describe('Android permissions', () => {
  test('what the app never uses is blocked in every build; drawing over apps outside development', () => {
    const always = [
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
      'android.permission.ACCESS_WIFI_STATE',
      'android.permission.RECEIVE_BOOT_COMPLETED',
      ...load().module.BADGE_PERMISSIONS,
    ];
    expect(release('production').android?.blockedPermissions).toEqual([...always, 'android.permission.SYSTEM_ALERT_WINDOW']);
    expect(release('preview').android?.blockedPermissions).toEqual([...always, 'android.permission.SYSTEM_ALERT_WINDOW']);
    expect(load({ EXPO_PUBLIC_APP_ENV: 'development' }).expo.android?.blockedPermissions).toEqual(always);
  });

  test('no permission is asked for on top of what the libraries need', () => {
    expect(release('production').android?.permissions).toBeUndefined();
  });

  // The manifests the build merges: a library that starts asking for something new fails here, so that it
  // is blocked, or explained in docs/release/PLAY_CONSOLE.md and the privacy text.
  test('the installed packages leave only the permissions Play Console is told about', () => {
    const asked = new Set<string>();
    const read = (dir: string) => {
      const manifest = path.join(dir, 'android/src/main/AndroidManifest.xml');
      if (!existsSync(manifest)) return;
      for (const [, name] of readFileSync(manifest, 'utf8').matchAll(/<uses-permission[^>]*android:name="([^"]+)"/g)) asked.add(name);
    };
    const modules = path.join(ROOT, 'node_modules');
    for (const name of readdirSync(modules)) {
      if (name.startsWith('@')) for (const scoped of readdirSync(path.join(modules, name))) read(path.join(modules, name, scoped));
      else read(path.join(modules, name));
    }
    const blocked = release('production').android?.blockedPermissions ?? [];
    const left = [...asked].filter((name) => !blocked.includes(name)).sort();
    expect(left).toEqual(['android.permission.ACCESS_NETWORK_STATE', 'android.permission.INTERNET', 'android.permission.POST_NOTIFICATIONS']);
    const told = readFileSync(path.join(ROOT, 'docs/release/PLAY_CONSOLE.md'), 'utf8');
    for (const name of left) expect(told).toContain(name.replace('android.permission.', ''));
  });
});

/** Every PrivacyInfo.xcprivacy the installed native packages ship (their ios folders, React Native's own). */
function privacyFiles(): string[] {
  const found: string[] = [];
  const walk = (dir: string, depth: number) => {
    if (depth > 5 || !existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory() && entry.name !== 'node_modules') walk(full, depth + 1);
      else if (entry.name === 'PrivacyInfo.xcprivacy') found.push(full);
    }
  };
  const modules = path.join(ROOT, 'node_modules');
  for (const name of readdirSync(modules)) {
    const packages = name.startsWith('@') ? readdirSync(path.join(modules, name)).map((inner) => path.join(name, inner)) : [name];
    for (const pkg of packages) {
      const dir = path.join(modules, pkg);
      if (!statSync(dir).isDirectory()) continue;
      walk(path.join(dir, 'ios'), 0);
    }
  }
  for (const part of ['React', 'ReactCommon', 'third-party-podspecs']) walk(path.join(modules, 'react-native', part), 0);
  return found;
}

/** The required-reason APIs a manifest declares: type → reasons. */
function declaredApis(file: string): Map<string, string[]> {
  const xml = readFileSync(file, 'utf8');
  const out = new Map<string, string[]>();
  for (const dict of xml.match(/<dict>[\s\S]*?<\/dict>/g) ?? []) {
    const type = dict.match(/<key>NSPrivacyAccessedAPIType<\/key>\s*<string>([^<]+)<\/string>/)?.[1];
    const reasons = dict.match(/<key>NSPrivacyAccessedAPITypeReasons<\/key>\s*<array>([\s\S]*?)<\/array>/)?.[1];
    if (type && reasons)
      out.set(
        type,
        [...reasons.matchAll(/<string>([^<]+)<\/string>/g)].map((match) => match[1]),
      );
  }
  return out;
}

describe('iOS privacy manifest', () => {
  test('it repeats every required-reason API the installed packages declare, and says the app does not track', () => {
    const { expo, module } = load();
    const declared = new Map(module.PRIVACY_ACCESSED_APIS.map((entry) => [entry.NSPrivacyAccessedAPIType, entry.NSPrivacyAccessedAPITypeReasons]));
    const files = privacyFiles();
    expect(files.length).toBeGreaterThan(5);
    const missing: string[] = [];
    for (const file of files) {
      for (const [type, reasons] of declaredApis(file)) {
        for (const reason of reasons) if (!declared.get(type)?.includes(reason)) missing.push(`${path.relative(ROOT, file)}: ${type} ${reason}`);
      }
    }
    expect(missing).toEqual([]);
    expect(expo.ios?.privacyManifests).toEqual({
      NSPrivacyAccessedAPITypes: module.PRIVACY_ACCESSED_APIS,
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
    });
  });
});

describe('app links', () => {
  test('off until the production host is given: no intent filter, no associated domain', () => {
    const expo = release('production');
    expect(expo.android?.intentFilters).toBeUndefined();
    expect(expo.ios?.associatedDomains).toBeUndefined();
  });

  test('with APP_LINKS_HOST: the website’s paths open the app on Android (verified) and iOS', () => {
    const { expo, module } = load({
      EXPO_PUBLIC_APP_ENV: 'production',
      EXPO_PUBLIC_API_BASE_URL: 'https://www.example.com',
      APP_LINKS_HOST: 'WWW.Example.com ',
    });
    expect(expo.ios?.associatedDomains).toEqual(['applinks:www.example.com']);
    expect(expo.android?.intentFilters).toEqual([
      {
        action: 'VIEW',
        autoVerify: true,
        data: module.APP_LINK_PATHS.map((entry) => ({ scheme: 'https', host: 'www.example.com', ...entry })),
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ]);
    // The website's list (bdh lib/server/app-links.ts): Home, the product list and products, categories,
    // brands, order confirmations, the reset link, Cart, Wishlist, My orders and Contact.
    expect(module.APP_LINK_PATHS.map((entry) => entry.path ?? `${entry.pathPrefix}*`)).toEqual([
      '/',
      '/products',
      '/products/*',
      '/categories/*',
      '/brands/*',
      '/order-confirmation/*',
      '/reset-password',
      '/cart',
      '/wishlist',
      '/orders',
      '/contact',
    ]);
  });

  test('a host with a scheme or a path stops the build', () => {
    expect(() => release('production', { APP_LINKS_HOST: 'https://www.example.com' })).toThrow(/APP_LINKS_HOST must be a host name/);
    expect(() => release('production', { APP_LINKS_HOST: 'www.example.com/app' })).toThrow(/APP_LINKS_HOST must be a host name/);
  });

  test('every linked path has a screen in the app', () => {
    const routes = [
      'app/(tabs)/(home)/index.tsx',
      'app/(tabs)/(search)/products',
      'app/products/[slug].tsx',
      'app/(tabs)/(categories)/categories/[slug].tsx',
      'app/(tabs)/(home)/brands/[slug].tsx',
      'app/(tabs)/(cart)/order-confirmation',
      'app/(tabs)/(account)/reset-password.tsx',
      'app/(tabs)/(cart)/cart.tsx',
      'app/(tabs)/(account)/wishlist.tsx',
      'app/(tabs)/(account)/orders',
      'app/(tabs)/(account)/contact.tsx',
    ];
    expect(routes.filter((route) => !existsSync(path.join(ROOT, route)))).toEqual([]);
  });
});

describe('eas.json', () => {
  const eas = JSON.parse(readFileSync(path.join(ROOT, 'eas.json'), 'utf8')) as {
    cli: { appVersionSource: string };
    build: Record<string, { environment?: string; channel?: string; autoIncrement?: boolean; distribution?: string }>;
    submit: Record<string, { android: { track: string; releaseStatus: string; rollout?: number } }>;
  };

  test('each build profile reads its own EAS environment; store builds number themselves', () => {
    expect(eas.cli.appVersionSource).toBe('remote');
    expect(Object.fromEntries(Object.entries(eas.build).map(([name, profile]) => [name, profile.environment]))).toEqual({
      development: 'development',
      e2e: 'development',
      preview: 'preview',
      production: 'production',
    });
    expect(eas.build.preview).toMatchObject({ distribution: 'store', channel: 'preview', autoIncrement: true });
    expect(eas.build.production).toMatchObject({ distribution: 'store', channel: 'production', autoIncrement: true });
  });

  test('submit: internal testing, the closed test, and production starting at 10%', () => {
    expect(eas.submit).toEqual({
      internal: { android: { track: 'internal', releaseStatus: 'completed' } },
      closed: { android: { track: 'alpha', releaseStatus: 'completed' } },
      production: { android: { track: 'production', releaseStatus: 'inProgress', rollout: 0.1 } },
    });
  });
});
