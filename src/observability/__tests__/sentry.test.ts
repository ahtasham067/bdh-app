import type { ErrorEvent } from '@sentry/react-native';

import { scrubBreadcrumb, scrubEvent, scrubText, scrubUrl } from '../sentry';

describe('personal data never leaves the phone', () => {
  test('email addresses and phone numbers in free text', () => {
    expect(scrubText('Order for ali@example.com, 0300-1234567 or +92 300 1234567')).toBe('Order for [Filtered], [Filtered] or [Filtered]');
  });

  test('query strings and fragments (search words, guest tokens)', () => {
    expect(scrubUrl('https://www.example.com/order-confirmation/12?x=1#t=secret')).toBe('https://www.example.com/order-confirmation/12');
  });

  test('an event keeps the customer id only and loses bodies, headers and sensitive fields', () => {
    const event = scrubEvent({
      type: undefined,
      message: 'Failed for sara@example.com',
      user: { id: 7, email: 'sara@example.com', ip_address: '1.2.3.4', username: 'Sara' },
      request: {
        url: 'https://www.example.com/api/orders?token=abc',
        method: 'POST',
        data: { name: 'Sara', phone: '03007654321' },
        headers: { Authorization: 'Bearer x' },
      },
      extra: { guestToken: 'g', nested: { address: '1 Mall Road', note: 'call 03001234567' }, status: 500 },
      contexts: { os: { name: 'Android' }, order: { phone_number: '03001234567', refreshToken: 'r' } },
      exception: { values: [{ type: 'Error', value: 'Invalid phone 03001234567' }] },
      breadcrumbs: [{ category: 'fetch', data: { url: 'https://x/api/auth/user-login?e=1', body: '{"password":"p"}', status_code: 401 } }],
    } as ErrorEvent);

    expect(event.user).toEqual({ id: 7 });
    expect(event.request).toEqual({ url: 'https://www.example.com/api/orders', method: 'POST' });
    expect(event.message).toBe('Failed for [Filtered]');
    expect(event.extra).toEqual({ guestToken: '[Filtered]', nested: { address: '[Filtered]', note: 'call [Filtered]' }, status: 500 });
    expect(event.contexts).toEqual({ os: { name: 'Android' }, order: { phone_number: '[Filtered]', refreshToken: '[Filtered]' } });
    expect(event.exception?.values?.[0].value).toBe('Invalid phone [Filtered]');
    expect(event.breadcrumbs).toEqual([{ category: 'fetch', data: { url: 'https://x/api/auth/user-login', status_code: 401 } }]);
  });

  test('a guest keeps no user at all', () => {
    expect(scrubEvent({ type: undefined, user: { email: 'a@b.co' } } as ErrorEvent).user).toBeUndefined();
  });

  test('breadcrumbs lose Authorization and request bodies', () => {
    expect(scrubBreadcrumb({ category: 'xhr', data: { url: '/api/addresses', authorization: 'Bearer t', request_body: '{}', method: 'GET' } })).toEqual({
      category: 'xhr',
      data: { url: '/api/addresses', authorization: '[Filtered]', method: 'GET' },
    });
  });
});
