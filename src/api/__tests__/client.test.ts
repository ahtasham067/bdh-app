import { Platform } from 'react-native';

import { api, authApi, call } from '../client';
import { ApiError } from '../errors';
import { APP_VERSION, NetworkError, REQUEST_TIMEOUT_MS } from '../http';
import { __resetSessionForTests, loadSession, saveSession, sessionStatus } from '@/auth/session';

jest.mock('@/observability/sentry', () => ({ addApiBreadcrumb: jest.fn() }));
const { addApiBreadcrumb } = jest.requireMock('@/observability/sentry') as { addApiBreadcrumb: jest.Mock };

const fetchMock = jest.fn<Promise<Response>, [Request]>();
global.fetch = fetchMock as unknown as typeof fetch;

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

/** A JWT whose claims say it lasts an hour. */
const jwt = (name: string) => `x.${btoa(JSON.stringify({ iat: 1, exp: 3601, sub: name }))}.sig`;

beforeEach(async () => {
  fetchMock.mockReset();
  addApiBreadcrumb.mockReset();
  __resetSessionForTests();
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
});

describe('every request', () => {
  test('asks for JSON exactly and names the app', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { status: 'ok' }));
    await expect(call(api.GET('/api/health'))).resolves.toEqual({ status: 'ok' });
    const request = fetchMock.mock.calls[0][0];
    expect(request.url).toBe('http://127.0.0.1:3100/api/health');
    expect(request.headers.get('Accept')).toBe('application/json');
    expect(request.headers.get('X-App-Platform')).toBe(Platform.OS === 'ios' ? 'ios' : 'android');
    expect(request.headers.get('X-App-Version')).toBe(APP_VERSION);
    expect(request.headers.get('Authorization')).toBeNull();
  });

  test('public calls never carry the customer token', async () => {
    await saveSession({ token: jwt('a') });
    fetchMock.mockResolvedValueOnce(json(200, { status: 'ok' }));
    await call(api.GET('/api/health'));
    expect(fetchMock.mock.calls[0][0].headers.get('Authorization')).toBeNull();
  });

  test('a failure becomes an ApiError with the Retry-After seconds and a breadcrumb without the body', async () => {
    fetchMock.mockResolvedValueOnce(json(429, { message: 'Too many requests', error: 'Too Many Requests' }, { 'Retry-After': '60' }));
    const error = await call(api.GET('/api/health')).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 429, retryAfter: 60 });
    expect(fetchMock).toHaveBeenCalledTimes(1); // never retried in a loop
    expect(addApiBreadcrumb).toHaveBeenCalledWith({ status: 429, path: '/api/health', code: undefined });
  });

  test('no answer within 15 s is a time-out', async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementationOnce(
      (request) => new Promise((_, reject) => request.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))),
    );
    const pending = call(api.GET('/api/health')).catch((caught: unknown) => caught);
    await jest.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    const error = await pending;
    jest.useRealTimers();
    expect(error).toBeInstanceOf(NetworkError);
    expect(error).toMatchObject({ kind: 'timeout' });
    expect(addApiBreadcrumb).toHaveBeenCalledWith({ path: '/api/health', failure: 'timeout' });
  });

  test('no connection', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    await expect(call(api.GET('/api/health'))).rejects.toMatchObject({ name: 'NetworkError', kind: 'offline' });
  });
});

describe('customer calls', () => {
  test('carry the Bearer token', async () => {
    await saveSession({ token: jwt('a'), refreshToken: 'r1' });
    fetchMock.mockResolvedValueOnce(json(200, []));
    await call(authApi.GET('/api/addresses'));
    expect(fetchMock.mock.calls[0][0].headers.get('Authorization')).toBe(`Bearer ${jwt('a')}`);
  });

  test('a 401 refreshes once and retries once with the new token', async () => {
    await saveSession({ token: jwt('a'), refreshToken: 'r1' });
    fetchMock
      .mockResolvedValueOnce(json(401, { error: 'Unauthorized' }))
      .mockResolvedValueOnce(json(200, { token: jwt('b'), refreshToken: 'r2', expiresAt: 9999999999 }))
      .mockResolvedValueOnce(json(200, []));
    await expect(call(authApi.GET('/api/addresses'))).resolves.toEqual([]);
    const [, refresh, retry] = fetchMock.mock.calls.map(([request]) => request);
    expect(refresh.url).toBe('http://127.0.0.1:3100/api/auth/refresh');
    expect(await refresh.json()).toEqual({ refreshToken: 'r1' });
    expect(retry.headers.get('Authorization')).toBe(`Bearer ${jwt('b')}`);
    expect(sessionStatus()).toBe('signedIn');
  });

  test('a second 401 after the refresh logs the customer out', async () => {
    await saveSession({ token: jwt('a'), refreshToken: 'r1' });
    fetchMock
      .mockResolvedValueOnce(json(401, { error: 'Unauthorized' }))
      .mockResolvedValueOnce(json(200, { token: jwt('b'), refreshToken: 'r2' }))
      .mockResolvedValueOnce(json(401, { error: 'Unauthorized' }));
    await expect(call(authApi.GET('/api/addresses'))).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(sessionStatus()).toBe('signedOut');
  });

  test('a refused refresh logs the customer out without a retry', async () => {
    await saveSession({ token: jwt('a'), refreshToken: 'r1' });
    fetchMock.mockResolvedValueOnce(json(401, { error: 'Unauthorized' })).mockResolvedValueOnce(json(401, { message: 'Invalid refresh token' }));
    await expect(call(authApi.GET('/api/addresses'))).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await loadSession()).toBeNull();
  });

  test('requests refused together share one refresh (refresh tokens are single use)', async () => {
    await saveSession({ token: jwt('a'), refreshToken: 'r1' });
    let refreshes = 0;
    fetchMock.mockImplementation(async (request) => {
      if (request.url.endsWith('/api/auth/refresh')) {
        refreshes += 1;
        return json(200, { token: jwt('b'), refreshToken: 'r2' });
      }
      return request.headers.get('Authorization') === `Bearer ${jwt('b')}` ? json(200, []) : json(401, { error: 'Unauthorized' });
    });
    await Promise.all([call(authApi.GET('/api/addresses')), call(authApi.GET('/api/orders')), call(authApi.GET('/api/addresses'))]);
    expect(refreshes).toBe(1);
  });
});
