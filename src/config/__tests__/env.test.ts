import { parseEnv } from '../env';

describe('parseEnv', () => {
  test('development may use the local test stack over http', () => {
    expect(parseEnv({ appEnv: 'development', apiBaseUrl: 'http://127.0.0.1:3100/' })).toEqual({
      appEnv: 'development',
      apiBaseUrl: 'http://127.0.0.1:3100',
      sentryDsn: null,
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

  test('the Sentry DSN is optional', () => {
    expect(parseEnv({ apiBaseUrl: 'https://www.example.com', sentryDsn: ' ' }).sentryDsn).toBeNull();
    expect(parseEnv({ apiBaseUrl: 'https://www.example.com', sentryDsn: 'https://key@o1.ingest.sentry.io/1' }).sentryDsn).toBe(
      'https://key@o1.ingest.sentry.io/1',
    );
  });
});
