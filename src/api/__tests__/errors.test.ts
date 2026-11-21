import { ApiError, isRetryable, parseRetryAfter, userMessage } from '../errors';
import { NetworkError } from '../http';

const load = { action: 'load the categories' };

describe('ApiError', () => {
  test('keeps status, path and code; the body stays out of enumerable fields and JSON', () => {
    const error = new ApiError({ status: 422, path: '/api/orders', body: { message: 'Store closed', code: 'store_closed', phone: '03001234567' } });
    expect(error).toMatchObject({ status: 422, path: '/api/orders', code: 'store_closed' });
    expect(Object.keys(error)).not.toContain('body');
    expect(JSON.stringify(error)).not.toContain('03001234567');
  });
});

describe('parseRetryAfter', () => {
  test('reads seconds or an HTTP date', () => {
    expect(parseRetryAfter('120')).toBe(120);
    expect(parseRetryAfter(new Date(1_000_000 + 30_000).toUTCString(), 1_000_000)).toBe(30);
    expect(parseRetryAfter(null)).toBeUndefined();
    expect(parseRetryAfter('soon')).toBeUndefined();
  });
});

describe('userMessage', () => {
  test('uses the website wording for each status', () => {
    expect(userMessage(new ApiError({ status: 404, path: '/api/x', body: { status: 404, error: 'Not Found' } }), load)).toBe(
      "We couldn't find what you're looking for. It may have been removed.",
    );
    expect(userMessage(new ApiError({ status: 429, path: '/api/x', body: { message: 'Too many requests', error: 'Too Many Requests' } }), load)).toBe(
      'Too many attempts. Please wait a few minutes and try again.',
    );
    expect(userMessage(new ApiError({ status: 422, path: '/api/x', body: { errors: ['Phone is invalid'] } }), load)).toBe('Phone is invalid.');
    expect(userMessage(new ApiError({ status: 500, path: '/api/x', body: '<html>' }), load)).toBe(
      'Something went wrong on our end while trying to load the categories. Please try again in a moment.',
    );
  });

  test('no connection, and anything unexpected', () => {
    expect(userMessage(new NetworkError('offline'), load)).toBe("We couldn't load the categories. Please check your internet connection and try again.");
    expect(userMessage(new TypeError('x is undefined'), load)).toBe('Something went wrong. Please try again.');
  });
});

describe('isRetryable', () => {
  test('only a lost connection, a time-out or a server error', () => {
    expect(isRetryable(new NetworkError('timeout'))).toBe(true);
    expect(isRetryable(new ApiError({ status: 503, path: '/', body: null }))).toBe(true);
    expect(isRetryable(new ApiError({ status: 429, path: '/', body: null }))).toBe(false);
    expect(isRetryable(new ApiError({ status: 404, path: '/', body: null }))).toBe(false);
    expect(isRetryable(new Error('bug'))).toBe(false);
  });
});
