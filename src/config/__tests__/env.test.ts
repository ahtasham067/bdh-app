import { parseEnv } from '../env';

describe('parseEnv', () => {
  test('development may use the local test stack over http', () => {
    expect(parseEnv({ appEnv: 'development', apiBaseUrl: 'http://127.0.0.1:3100/' })).toEqual({
      appEnv: 'development',
      apiBaseUrl: 'http://127.0.0.1:3100',
      siteUrl: 'http://127.0.0.1:3100',
      sentryDsn: null,
      pushTestToken: null,
      problems: [],
    });
  });

  test('preview and production need an https site', () => {
    expect(parseEnv({ appEnv: 'production', apiBaseUrl: 'http://www.example.com' })).toMatchObject({
      apiBaseUrl: null,
      problems: ['EXPO_PUBLIC_API_BASE_URL must use https in production builds.'],
    });
    expect(parseEnv({ appEnv: 'preview', apiBaseUrl: 'https://www.example.com' })).toMatchObject({ apiBaseUrl: 'https://www.example.com', problems: [] });
  });

  test('a missing or malformed address is reported, not used', () => {
    expect(parseEnv({ appEnv: 'development' })).toMatchObject({ apiBaseUrl: null, problems: ['EXPO_PUBLIC_API_BASE_URL is not set.'] });
    expect(parseEnv({ apiBaseUrl: 'www.example.com' }).problems).toEqual(['EXPO_PUBLIC_API_BASE_URL must be an http(s) address.']);
  });

  test('an unknown app environment falls back to development and is reported', () => {
    const env = parseEnv({ appEnv: 'staging', apiBaseUrl: 'https://www.example.com' });
    expect(env.appEnv).toBe('development');
    expect(env.problems).toEqual(['EXPO_PUBLIC_APP_ENV "staging" is not one of development, preview, production.']);
  });

  test('the stand-in push token: development builds only, and only an Expo push token', () => {
    const site = { apiBaseUrl: 'https://www.example.com' };
    expect(parseEnv({ ...site, appEnv: 'development', pushTestToken: 'ExponentPushToken[bdh-dev-phone]' }).pushTestToken).toBe(
      'ExponentPushToken[bdh-dev-phone]',
    );
    expect(parseEnv({ ...site, appEnv: 'production', pushTestToken: 'ExponentPushToken[bdh-dev-phone]' }).pushTestToken).toBeNull();
    expect(parseEnv({ ...site, appEnv: 'preview', pushTestToken: 'ExponentPushToken[bdh-dev-phone]' }).pushTestToken).toBeNull();
    expect(parseEnv({ ...site, appEnv: 'development', pushTestToken: 'fcm:abc' })).toMatchObject({
      pushTestToken: null,
      problems: ['EXPO_PUBLIC_PUSH_TEST_TOKEN must look like ExponentPushToken[bdh-dev-phone].'],
    });
  });

  describe('the website’s address (EXPO_PUBLIC_SITE_URL)', () => {
    const api = { appEnv: 'production', apiBaseUrl: 'https://api.example.com' };

    test('unset or blank: the API’s address, with no problem', () => {
      expect(parseEnv(api)).toMatchObject({ siteUrl: 'https://api.example.com', problems: [] });
      expect(parseEnv({ ...api, siteUrl: '  ' })).toMatchObject({ siteUrl: 'https://api.example.com', problems: [] });
      expect(parseEnv({ appEnv: 'development' }).siteUrl).toBeNull();
    });

    test('set: its own address, without the trailing slash', () => {
      expect(parseEnv({ ...api, siteUrl: 'https://www.example.com/' })).toMatchObject({
        apiBaseUrl: 'https://api.example.com',
        siteUrl: 'https://www.example.com',
        problems: [],
      });
      expect(parseEnv({ appEnv: 'development', apiBaseUrl: 'http://127.0.0.1:3100', siteUrl: 'http://192.168.1.20:3100' }).siteUrl).toBe(
        'http://192.168.1.20:3100',
      );
    });

    test('a path, a query, a user name or no scheme is reported, and the API’s address is used', () => {
      for (const siteUrl of ['https://www.example.com/shop', 'https://www.example.com?x=1', 'https://user@www.example.com', 'www.example.com']) {
        expect(parseEnv({ ...api, siteUrl })).toMatchObject({
          siteUrl: 'https://api.example.com',
          problems: ['EXPO_PUBLIC_SITE_URL must be an http(s) address with no path, such as https://www.example.com.'],
        });
      }
    });

    test('http outside development is reported, and the API’s address is used', () => {
      expect(parseEnv({ ...api, appEnv: 'preview', siteUrl: 'http://www.example.com' })).toMatchObject({
        siteUrl: 'https://api.example.com',
        problems: ['EXPO_PUBLIC_SITE_URL must use https in preview builds.'],
      });
    });
  });

  test('the Sentry DSN is optional', () => {
    expect(parseEnv({ apiBaseUrl: 'https://www.example.com', sentryDsn: ' ' }).sentryDsn).toBeNull();
    expect(parseEnv({ apiBaseUrl: 'https://www.example.com', sentryDsn: 'https://key@o1.ingest.sentry.io/1' }).sentryDsn).toBe(
      'https://key@o1.ingest.sentry.io/1',
    );
  });
});
