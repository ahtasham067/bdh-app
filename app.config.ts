// The app's configuration (Expo). Values that differ per build come from the EAS build profile's
// env (eas.json) or, in development, from .env.local: names only in git, never a key.
// - EXPO_PUBLIC_APP_ENV: development | preview | production (cleartext HTTP only in development)
// - EXPO_PUBLIC_API_BASE_URL: the site (the test stack in development); https outside development
// - SENTRY_ORG, SENTRY_PROJECT (+ SENTRY_AUTH_TOKEN as an EAS secret): source maps at build time
// - GOOGLE_MAPS_ANDROID_API_KEY, GOOGLE_MAPS_IOS_API_KEY (EAS env, sensitive; .env.local in development):
//   the Maps SDK keys, restricted to the app. Without one the checkout's map isn't drawn (the Android
//   SDK can't start without its key) and the order goes without a pin, for the shop to price.
import type { ConfigContext, ExpoConfig } from 'expo/config';

/** The Expo project's id, printed by `eas init` (not a secret). Empty until the owner links the project. */
const EAS_PROJECT_ID = 'b1ca9bb5-e354-4e80-81cc-7215cb486f7e';

// The website's tokens (src/theme/tokens.ts): navy for the icon, sky for the splash and the page.
const NAVY = '#1e2a78';
const SKY = '#dcebf7';
/** The splash tile's width in dp: the same as the in-app splash (src/components/BrandSplash.tsx). */
const SPLASH_TILE = 112;

type AppEnv = 'development' | 'preview' | 'production';

function appEnv(): AppEnv {
  const value = process.env.EXPO_PUBLIC_APP_ENV?.trim() || 'development';
  if (value !== 'development' && value !== 'preview' && value !== 'production') {
    throw new Error(`EXPO_PUBLIC_APP_ENV must be development, preview or production (got "${value}").`);
  }
  return value;
}

/** Preview and production builds must name an https site; development may use the local test stack. */
function checkApiBaseUrl(env: AppEnv): void {
  if (env === 'development') return;
  const url = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (!url || !url.toLowerCase().startsWith('https://')) {
    throw new Error(
      `EXPO_PUBLIC_API_BASE_URL must be an https address for ${env} builds. Set it in eas.json (build.${env}.env) once the ` +
        'site address is decided (docs/spec/YOU_MUST_DO.md "Remaining open questions").',
    );
  }
}

/** The Maps SDK keys, from the build's environment (never in git); unset: no map. */
const MAPS_ANDROID_KEY = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim() || undefined;
const MAPS_IOS_KEY = process.env.GOOGLE_MAPS_IOS_API_KEY?.trim() || undefined;

export default ({ config }: ConfigContext): ExpoConfig => {
  const env = appEnv();
  checkApiBaseUrl(env);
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
    },
    android: {
      package: 'pk.bdh.app',
      adaptiveIcon: {
        foregroundImage: './assets/adaptive-icon.png',
        monochromeImage: './assets/monochrome-icon.png',
        backgroundColor: NAVY,
      },
      predictiveBackGestureEnabled: false,
    },
    plugins: [
      'expo-router',
      ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: SPLASH_TILE, backgroundColor: SKY }],
      ['expo-secure-store', { configureAndroidBackup: true, faceIDPermission: false }],
      'expo-image',
      'expo-web-browser',
      ['expo-build-properties', { android: { usesCleartextTraffic: env === 'development' } }],
      ['react-native-maps', { androidGoogleMapsApiKey: MAPS_ANDROID_KEY, iosGoogleMapsApiKey: MAPS_IOS_KEY }],
      [
        'expo-location',
        {
          locationWhenInUsePermission: 'BDH uses your location only when you tap “Use my current location”, to put the delivery pin where you are.',
          locationAlwaysAndWhenInUsePermission: false,
          locationAlwaysPermission: false,
          isAndroidBackgroundLocationEnabled: false,
        },
      ],
      [
        '@sentry/react-native/expo',
        {
          organization: process.env.SENTRY_ORG,
          project: process.env.SENTRY_PROJECT ?? 'bdh-app',
        },
      ],
    ],
    experiments: { typedRoutes: true, reactCompiler: true },
    extra: {
      ...config.extra,
      // Which builds carry a Maps key: the checkout draws the map only then.
      maps: { android: Boolean(MAPS_ANDROID_KEY), ios: Boolean(MAPS_IOS_KEY) },
      ...(EAS_PROJECT_ID ? { eas: { projectId: EAS_PROJECT_ID } } : {}),
    },
  };
};
