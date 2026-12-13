// The app's settings from EXPO_PUBLIC_* variables (STACK_AND_PLAN "Environment variables"). Expo
// inlines them at bundle time: from `.env` / `.env.local` in development, from the EAS build
// profile's env in builds. Names only in git; no secrets here (EXPO_PUBLIC_* values ship in the app).
import { validPushToken } from '@/push/token';

export type AppEnv = 'development' | 'preview' | 'production';

export interface Env {
  appEnv: AppEnv;
  /** The API's address without a trailing slash, or null when not set. Only the API layer reads it. */
  apiBaseUrl: string | null;
  /**
   * The website's address for its pages and shared links (the website's NEXT_PUBLIC_SITE_URL): the API's
   * address unless EXPO_PUBLIC_SITE_URL names another one (the API on `api.<domain>`).
   */
  siteUrl: string | null;
  /** Sentry's DSN, or null: crash reporting stays off without one. */
  sentryDsn: string | null;
  /**
   * Development builds only: a stand-in Expo push token for the test stack's push mock, while the build
   * can't get a real one (no Firebase yet). Always null in preview and production builds.
   */
  pushTestToken: string | null;
  /** What is wrong with the settings, for the developer (empty when all is well). */
  problems: string[];
}

export interface RawEnv {
  appEnv?: string;
  apiBaseUrl?: string;
  siteUrl?: string;
  sentryDsn?: string;
  pushTestToken?: string;
}

const APP_ENVS: readonly AppEnv[] = ['development', 'preview', 'production'];

export function parseEnv(raw: RawEnv): Env {
  const problems: string[] = [];
  const appEnv = APP_ENVS.find((value) => value === raw.appEnv?.trim()) ?? 'development';
  if (raw.appEnv?.trim() && appEnv !== raw.appEnv.trim()) problems.push(`EXPO_PUBLIC_APP_ENV "${raw.appEnv}" is not one of ${APP_ENVS.join(', ')}.`);

  let apiBaseUrl: string | null = null;
  const url = raw.apiBaseUrl?.trim();
  if (!url) {
    problems.push('EXPO_PUBLIC_API_BASE_URL is not set.');
  } else if (!/^https?:\/\/[^/\s]+/i.test(url)) {
    problems.push('EXPO_PUBLIC_API_BASE_URL must be an http(s) address.');
  } else if (appEnv !== 'development' && !url.toLowerCase().startsWith('https://')) {
    // Cleartext HTTP is allowed only in development builds (the local test stack).
    problems.push(`EXPO_PUBLIC_API_BASE_URL must use https in ${appEnv} builds.`);
  } else {
    apiBaseUrl = url.replace(/\/+$/, '');
  }

  // Optional: blank means the API's address. Only an origin: the app adds the paths.
  let siteUrl = apiBaseUrl;
  const site = raw.siteUrl?.trim();
  if (site) {
    if (!/^https?:\/\/[^/?#@\s]+\/*$/i.test(site)) {
      problems.push('EXPO_PUBLIC_SITE_URL must be an http(s) address with no path, such as https://www.example.com.');
    } else if (appEnv !== 'development' && !site.toLowerCase().startsWith('https://')) {
      problems.push(`EXPO_PUBLIC_SITE_URL must use https in ${appEnv} builds.`);
    } else {
      siteUrl = site.replace(/\/+$/, '');
    }
  }

  const sentryDsn = raw.sentryDsn?.trim() || null;

  let pushTestToken: string | null = null;
  const stand = raw.pushTestToken?.trim();
  if (stand && appEnv === 'development') {
    if (validPushToken(stand)) pushTestToken = stand;
    else problems.push('EXPO_PUBLIC_PUSH_TEST_TOKEN must look like ExponentPushToken[bdh-dev-phone].');
  }
  return { appEnv, apiBaseUrl, siteUrl, sentryDsn, pushTestToken, problems };
}

export const env: Env = parseEnv({
  appEnv: process.env.EXPO_PUBLIC_APP_ENV,
  apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL,
  siteUrl: process.env.EXPO_PUBLIC_SITE_URL,
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  pushTestToken: process.env.EXPO_PUBLIC_PUSH_TEST_TOKEN,
});
