// The app's configuration (Expo). Values that differ per build come from the EAS build profile's
// env (eas.json) or, in development, from .env.local: names only in git, never a key.
// - EXPO_PUBLIC_APP_ENV: development | preview | production (cleartext HTTP only in development)
// - EXPO_PUBLIC_API_BASE_URL: the API, the website itself or `api.<domain>` (the test stack in
//   development); https outside development
// - EXPO_PUBLIC_SITE_URL (optional): the website's address for its pages and shared links, when the API
//   has its own host; unset or blank, the API's address. https outside development, no path
// - SENTRY_ORG, SENTRY_PROJECT (+ SENTRY_AUTH_TOKEN as an EAS secret): source maps at build time
// - GOOGLE_SERVICES_JSON: an EAS file variable, the path of Firebase's google-services.json, so Android
//   can get push tokens (FCM). Without it the build still works, but gets no push token.
// - APP_LINKS_HOST: the production site's host (www.example.com) once it is decided. Set, the website's
//   addresses open the app (Android App Links, iOS universal links); unset, they open in the browser.
//   The website must answer for it too: APPLE_TEAM_ID (its apple-app-site-association) and the Play
//   app-signing SHA-256 in public/.well-known/assetlinks.json.
// Versions: `version` is the store version, changed by hand for each release; the build numbers
// (android.versionCode, ios.buildNumber) live on EAS (eas.json appVersionSource "remote") and go up by
// themselves on every preview and production build.
// Updates: JavaScript-only fixes can go out by EAS Update to builds with the same runtime version,
// which the `fingerprint` policy derives from everything native (a new native module or permission
// means a new store build).
import type { ConfigContext, ExpoConfig } from 'expo/config';

/** The Expo project's id, printed by `eas init` (not a secret). Empty until the owner links the project. */
const EAS_PROJECT_ID = 'b1ca9bb5-e354-4e80-81cc-7215cb486f7e';

// The website's tokens (src/theme/tokens.ts): navy for the icon, sky for the splash and the page.
const NAVY = '#1e2a78';
const SKY = '#dcebf7';
/** The splash tile's width in dp: the same as the in-app splash (src/components/BrandSplash.tsx). */
const SPLASH_TILE = 112;

type AppEnv = 'development' | 'preview' | 'production';

/**
 * The website addresses that open the app: exactly the website's own list (bdh lib/server/app-links.ts,
 * its apple-app-site-association), as path (exact) or pathPrefix (and everything below).
 */
export const APP_LINK_PATHS: { path?: string; pathPrefix?: string }[] = [
  { path: '/' },
  { path: '/products' },
  { pathPrefix: '/products/' },
  { pathPrefix: '/categories/' },
  { pathPrefix: '/brands/' },
  { pathPrefix: '/order-confirmation/' },
  { path: '/reset-password' },
  { path: '/cart' },
  { path: '/wishlist' },
  { path: '/orders' },
  { path: '/contact' },
];

/** What expo-notifications' ShortcutBadger 1.1.22 asks the phone makers' launchers for. The app sets no badge. */
export const BADGE_PERMISSIONS = [
  'com.android.launcher.permission.READ_SETTINGS',
  'com.android.launcher.permission.WRITE_SETTINGS',
  'com.android.launcher.permission.INSTALL_SHORTCUT',
  'com.android.launcher.permission.UNINSTALL_SHORTCUT',
  'com.sec.android.provider.badge.permission.READ',
  'com.sec.android.provider.badge.permission.WRITE',
  'com.htc.launcher.permission.READ_SETTINGS',
  'com.htc.launcher.permission.UPDATE_SHORTCUT',
  'com.sonyericsson.home.permission.BROADCAST_BADGE',
  'com.sonymobile.home.permission.PROVIDER_INSERT_BADGE',
  'com.anddoes.launcher.permission.UPDATE_COUNT',
  'com.majeur.launcher.permission.UPDATE_BADGE',
  'com.huawei.android.launcher.permission.CHANGE_BADGE',
  'com.huawei.android.launcher.permission.READ_SETTINGS',
  'com.huawei.android.launcher.permission.WRITE_SETTINGS',
  'android.permission.READ_APP_BADGE',
  'com.oppo.launcher.permission.READ_SETTINGS',
  'com.oppo.launcher.permission.WRITE_SETTINGS',
  'me.everything.badger.permission.BADGE_COUNT_READ',
  'me.everything.badger.permission.BADGE_COUNT_WRITE',
];

/**
 * Permissions the app never uses, removed from what libraries and the template add: no files in shared
 * storage, no biometrics (NON_FUNCTIONAL: later, if ever), no Wi-Fi details (NetInfo asks for them only
 * when granted; whether there is a connection needs ACCESS_NETWORK_STATE alone), no start after a reboot
 * (expo-notifications' own scheduled notifications; the app has none, only pushes), no number on the icon
 * (ShortcutBadger, below), and outside development no drawing over other apps (the developer menu's overlay).
 * What is left, with the reason for each: docs/release/PLAY_CONSOLE.md "Permissions".
 */
function blockedPermissions(env: AppEnv): string[] {
  return [
    'android.permission.READ_EXTERNAL_STORAGE',
    'android.permission.WRITE_EXTERNAL_STORAGE',
    'android.permission.USE_BIOMETRIC',
    'android.permission.USE_FINGERPRINT',
    'android.permission.ACCESS_WIFI_STATE',
    'android.permission.RECEIVE_BOOT_COMPLETED',
    ...BADGE_PERMISSIONS,
    ...(env === 'development' ? [] : ['android.permission.SYSTEM_ALERT_WINDOW']),
  ];
}

/**
 * iOS privacy manifest: the "required reason" APIs the app's native code uses, as the installed packages
 * declare them in their own PrivacyInfo.xcprivacy (React Native, Expo modules). Apple doesn't read every
 * library's file in a static CocoaPods build, so the app repeats them (docs.expo.dev/guides/apple-privacy).
 * A test fails when an installed package declares one that is missing here. No tracking, no tracking
 * domains; what the app collects is declared in App Store Connect (docs/release/PRIVACY_ANSWERS.md).
 */
export const PRIVACY_ACCESSED_APIS: { NSPrivacyAccessedAPIType: string; NSPrivacyAccessedAPITypeReasons: string[] }[] = [
  { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
  { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1', '0A2A.1', '3B52.1'] },
  { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
  { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace', NSPrivacyAccessedAPITypeReasons: ['E174.1', '85F4.1'] },
];

/** The production site's host for app links, or null while it isn't set. */
function appLinksHost(): string | null {
  const host = process.env.APP_LINKS_HOST?.trim().toLowerCase();
  if (!host) return null;
  if (!/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)) {
    throw new Error(`APP_LINKS_HOST must be a host name such as www.example.com, without https:// or a path (got "${host}").`);
  }
  return host;
}

function appEnv(): AppEnv {
  const value = process.env.EXPO_PUBLIC_APP_ENV?.trim() || 'development';
  if (value !== 'development' && value !== 'preview' && value !== 'production') {
    throw new Error(`EXPO_PUBLIC_APP_ENV must be development, preview or production (got "${value}").`);
  }
  return value;
}

/**
 * Preview and production builds must name https addresses; development may use the local test stack.
 * The API's address is required; the website's is optional (blank: the API's) and only an origin.
 */
function checkAddresses(env: AppEnv): void {
  if (env === 'development') return;
  const where =
    `Set it as an EAS environment variable of the "${env}" environment (expo.dev, the project's Environment ` + 'variables); docs/YOU_MUST_DO.md "Addresses".';
  const api = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (!api || !api.toLowerCase().startsWith('https://')) {
    throw new Error(`EXPO_PUBLIC_API_BASE_URL must be an https address for ${env} builds. ${where}`);
  }
  const site = process.env.EXPO_PUBLIC_SITE_URL?.trim();
  if (site && !/^https:\/\/[^/?#@\s]+\/*$/i.test(site)) {
    throw new Error(`EXPO_PUBLIC_SITE_URL must be an https address with no path (https://www.example.com) for ${env} builds, or unset. ${where}`);
  }
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const env = appEnv();
  checkAddresses(env);
  const linksHost = appLinksHost();
  return {
    ...config,
    name: 'BDH',
    slug: 'bdh-app',
    version: '1.0.0',
    scheme: 'bdh',
    platforms: ['ios', 'android'],
    orientation: 'portrait',
    userInterfaceStyle: 'light',
    backgroundColor: SKY,
    // Android's own widgets (text selection, system dialogs) in the website's navy, not Expo's default.
    primaryColor: NAVY,
    icon: './assets/icon.png',
    ios: {
      bundleIdentifier: 'pk.bdh.app',
      supportsTablet: false,
      config: { usesNonExemptEncryption: false },
      infoPlist: { ITSAppUsesNonExemptEncryption: false },
      privacyManifests: { NSPrivacyAccessedAPITypes: PRIVACY_ACCESSED_APIS, NSPrivacyTracking: false, NSPrivacyTrackingDomains: [] },
      ...(linksHost ? { associatedDomains: [`applinks:${linksHost}`] } : {}),
    },
    android: {
      package: 'pk.bdh.app',
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        monochromeImage: './assets/monochrome-icon.png',
        backgroundColor: NAVY,
      },
      predictiveBackGestureEnabled: false,
      blockedPermissions: blockedPermissions(env),
      ...(linksHost
        ? {
            intentFilters: [
              {
                action: 'VIEW',
                autoVerify: true,
                data: APP_LINK_PATHS.map((entry) => ({ scheme: 'https', host: linksHost, ...entry })),
                category: ['BROWSABLE', 'DEFAULT'],
              },
            ],
          }
        : {}),
      // Firebase only delivers Android's pushes (FCM): no other Firebase SDK (NON_FUNCTIONAL "Notifications").
      ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
    },
    plugins: [
      'expo-router',
      ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: SPLASH_TILE, backgroundColor: SKY }],
      ['expo-secure-store', { configureAndroidBackup: true, faceIDPermission: false }],
      'expo-image',
      'expo-web-browser',
      ['expo-build-properties', { android: { usesCleartextTraffic: env === 'development' } }],
      // Order updates (M5): the status-bar icon (white letters, tinted navy) and the channel every push
      // names; the app creates it as "Order updates", importance high (src/push/permission.ts).
      ['expo-notifications', { icon: './assets/notification-icon.png', color: NAVY, defaultChannel: 'order-updates' }],
      [
        '@sentry/react-native/expo',
        {
          organization: process.env.SENTRY_ORG,
          project: process.env.SENTRY_PROJECT ?? 'bdh-app',
        },
      ],
    ],
    // EAS Update: the build's channel (eas.json) picks the updates; a development build ignores them.
    runtimeVersion: { policy: 'fingerprint' },
    updates: { url: `https://u.expo.dev/${EAS_PROJECT_ID}` },
    experiments: { typedRoutes: true, reactCompiler: true },
    extra: {
      ...config.extra,
      ...(EAS_PROJECT_ID ? { eas: { projectId: EAS_PROJECT_ID } } : {}),
    },
  };
};
