import type { ErrorEvent, TransactionEvent } from '@sentry/react-native';

import { scrubBreadcrumb, scrubEvent, scrubText, scrubTransaction, scrubUrl, scrubValue, tracesSamplerFor, updateTags } from '../sentry';

describe('personal data never leaves the phone', () => {
  test('email addresses and phone numbers in free text', () => {
    expect(scrubText('Order for ali@example.com, 0300-1234567 or +92 300 1234567')).toBe('Order for [Filtered], [Filtered] or [Filtered]');
  });

  test('query strings and fragments (search words, guest tokens)', () => {
    expect(scrubUrl('https://www.example.com/order-confirmation/12?x=1#t=secret')).toBe('https://www.example.com/order-confirmation/12');
  });

  test('an event keeps the user id only (Sentry’s installation id) and loses bodies, headers and sensitive fields', () => {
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

  test('a user without an id is dropped (the app sets none; the SDK copies the native installation id)', () => {
    expect(scrubEvent({ type: undefined, user: { email: 'a@b.co' } } as ErrorEvent).user).toBeUndefined();
  });

  test('a push token in a URL’s path', () => {
    expect(scrubUrl('https://www.example.com/api/push/devices/ExponentPushToken%5Babcdefghijklmnop%5D')).toBe(
      'https://www.example.com/api/push/devices/ExponentPushToken[abcd…]',
    );
    expect(scrubValue({ url: '/api/push/devices/ExponentPushToken[abcdefghijklmnop]' })).toEqual({ url: '/api/push/devices/ExponentPushToken[abcd…]' });
  });

  test('a network breadcrumb loses its query and fragment, wherever the SDK puts them', () => {
    expect(
      scrubBreadcrumb({
        category: 'http',
        data: { url: 'https://x/api/products?search=ali', 'http.query': 'search=ali', 'http.fragment': '#t=secret', method: 'GET', status_code: 200 },
      }),
    ).toEqual({ category: 'http', data: { url: 'https://x/api/products', method: 'GET', status_code: 200 } });
  });

  test('a touch keeps the components’ names, never what was on the screen', () => {
    const touch = scrubBreadcrumb({
      category: 'touch',
      type: 'user',
      level: 'info',
      message: 'Touch event within element: Sara Khan, 1 Mall Road',
      data: {
        path: [
          { name: 'Pressable', label: 'Sara Khan, 1 Mall Road', file: 'OrderView.tsx' },
          { name: 'AddressCard', element: 'View', label: 'Delivery address' },
        ],
      },
    });
    expect(touch).toEqual({
      category: 'touch',
      type: 'user',
      level: 'info',
      message: 'Touch event within element: Pressable (OrderView.tsx)',
      data: {
        path: [
          { name: 'Pressable', file: 'OrderView.tsx' },
          { name: 'AddressCard', element: 'View' },
        ],
      },
    });
    expect(scrubBreadcrumb({ category: 'touch', message: 'Touch event within element: Sara Khan', data: {} }).message).toBe(
      'Touch event within element: an element',
    );
  });

  test('a rage tap keeps the count and the route, never the label or its node', () => {
    const rage = scrubBreadcrumb({
      category: 'ui.multiClick',
      type: 'default',
      message: 'Sara Khan',
      data: {
        clickCount: 4,
        metric: true,
        route: 'orders/[id]',
        node: { tagName: 'Text', textContent: 'Sara Khan', attributes: { 'aria-label': 'Sara Khan' } },
        path: [{ name: 'Text', label: 'Sara Khan' }],
      },
    });
    expect(rage).toEqual({
      category: 'ui.multiClick',
      type: 'default',
      message: 'Text',
      data: { path: [{ name: 'Text' }], clickCount: 4, route: 'orders/[id]' },
    });
  });

  test('the trace context keeps its ids, and its data is scrubbed', () => {
    const event = scrubEvent({
      type: undefined,
      contexts: { trace: { trace_id: 't1', span_id: 's1', op: 'navigation', data: { 'url.full': 'https://x/search?search=ali', note: 'ali@example.com' } } },
    } as ErrorEvent);
    expect(event.contexts?.trace).toEqual({ trace_id: 't1', span_id: 's1', op: 'navigation', data: { 'url.full': 'https://x/search', note: '[Filtered]' } });
  });

  test('breadcrumbs lose Authorization and request bodies', () => {
    expect(scrubBreadcrumb({ category: 'xhr', data: { url: '/api/addresses', authorization: 'Bearer t', request_body: '{}', method: 'GET' } })).toEqual({
      category: 'xhr',
      data: { url: '/api/addresses', authorization: '[Filtered]', method: 'GET' },
    });
  });
});

// NON_FUNCTIONAL "Crash and error reporting": one case per kind of personal data, wherever it turns up.
describe('one case per kind of data', () => {
  test.each([
    ['an email address', 'Sent to ali@example.com today', 'Sent to [Filtered] today'],
    ['a phone number as typed', 'Call 03001234567', 'Call [Filtered]'],
    ['a phone number with a dash', 'Call 0300-1234567', 'Call [Filtered]'],
    ['a phone number with a space', 'Call 0300 1234567', 'Call [Filtered]'],
    ['an international phone number', 'Call +92 300 1234567', 'Call [Filtered]'],
    ['an international phone number without +', 'Call 923001234567', 'Call [Filtered]'],
    ['a push token', 'Device ExponentPushToken[abcdefghijklmnop] failed', 'Device ExponentPushToken[abcd…] failed'],
    ['a URL-encoded push token', 'DELETE /api/push/devices/ExponentPushToken%5Babcdefghijklmnop%5D', 'DELETE /api/push/devices/ExponentPushToken[abcd…]'],
    [
      'a guest token in a link',
      'Opened https://www.example.com/order-confirmation/12#t=0123456789abcdef',
      'Opened https://www.example.com/order-confirmation/12',
    ],
    ['a guest token in an app link', 'Opened bdh://order-confirmation/12#t=0123456789abcdef', 'Opened bdh://order-confirmation/12'],
    ['a guest token after a bare path', 'Route /order-confirmation/12#t=0123456789abcdef shown', 'Route /order-confirmation/12#t=[Filtered] shown'],
    ['search words in a query', 'GET /api/products?search=ali&page=2 failed', 'GET /api/products failed'],
    ['a reset token in a link', 'Link https://www.example.com/reset-password?token=abc123 opened', 'Link https://www.example.com/reset-password opened'],
  ])('%s in free text', (_kind, text, scrubbed) => {
    expect(scrubText(text)).toBe(scrubbed);
  });

  test.each([
    'token',
    'refreshToken',
    'guestToken',
    'password',
    'phone',
    'phone_number',
    'email',
    'name',
    'address',
    'authorization',
    'Authorization',
    'cookie',
  ])('the field "%s" is filtered at any depth', (key) => {
    expect(scrubValue({ order: { [key]: 'secret value' }, status: 422 })).toEqual({ order: { [key]: '[Filtered]' }, status: 422 });
  });

  test.each(['/api/auth/user-login', '/api/orders', '/api/orders/12/guest', '/api/addresses/3', '/api/payments/payfast/initiate'])(
    'the request and response bodies of %s never leave the phone',
    (path) => {
      const crumb = scrubBreadcrumb({
        category: 'fetch',
        data: {
          url: `https://www.example.com${path}?x=1`,
          method: 'POST',
          status_code: 422,
          body: '{"phone":"03001234567"}',
          request_body: '{}',
          response_body: '{"message":"x"}',
          data: { a: 1 },
        },
      });
      expect(crumb.data).toEqual({ url: `https://www.example.com${path}`, method: 'POST', status_code: 422 });
    },
  );

  test('an event loses its request headers (Authorization), keeping the method and the address without its query', () => {
    const event = scrubEvent({
      type: undefined,
      request: { url: '/api/me?x=1', method: 'GET', headers: { Authorization: 'Bearer t', Cookie: 'c' } },
    } as ErrorEvent);
    expect(event.request).toEqual({ url: '/api/me', method: 'GET' });
  });
});

test('reports name the JavaScript that ran: the EAS Update id, or none (development, the build’s own)', () => {
  expect(updateTags()).toEqual({
    'expo-update-id': expect.any(String),
    'expo-is-embedded-update': expect.stringMatching(/^(true|false)$/),
    'expo-channel': expect.any(String),
  });
});

// Timing data (transactions), which beforeSend never sees: spans shaped as @sentry/core's fetch.js records them.
describe('timing data', () => {
  const PUSH = 'ExponentPushToken%5Babcdefghijklmnop%5D';
  const transaction = (): TransactionEvent => ({
    type: 'transaction',
    transaction: 'orders/[id]',
    user: { id: 'installation-id', ip_address: '1.2.3.4', email: 'sara@example.com' },
    contexts: { trace: { trace_id: 't1', span_id: 's1', op: 'navigation', data: { 'route.name': 'orders/[id]' } }, app: { app_version: '1.0.0' } },
    breadcrumbs: [{ category: 'touch', message: 'Touch event within element: Sara Khan', data: { path: [{ name: 'Text', label: 'Sara Khan' }] } }],
    spans: [
      {
        span_id: 'a',
        trace_id: 't1',
        start_timestamp: 1,
        timestamp: 2,
        op: 'http.client',
        description: 'GET https://x/api/products',
        data: {
          url: 'https://x/api/products?search=sara',
          type: 'fetch',
          'http.method': 'GET',
          'http.url': 'https://x/api/products?search=sara',
          'url.full': 'https://x/api/products?search=sara',
          'server.address': 'x',
          'http.query': '?search=sara',
          'http.response.status_code': 200,
        },
      },
      {
        span_id: 'b',
        trace_id: 't1',
        start_timestamp: 2,
        timestamp: 3,
        op: 'http.client',
        description: `DELETE https://x/api/push/devices/${PUSH}`,
        data: { url: `https://x/api/push/devices/${PUSH}`, 'http.fragment': '#t=guest-token', 'http.method': 'DELETE' },
      },
      { span_id: 'c', trace_id: 't1', start_timestamp: 3, timestamp: 4, op: 'ui.load', description: 'Failed for sara@example.com', data: {} },
    ],
  });

  test('a request’s span keeps its method, status and timing, never its query, fragment or push token', () => {
    const [search, push, other] = scrubTransaction(transaction()).spans ?? [];
    expect(search).toEqual({
      span_id: 'a',
      trace_id: 't1',
      start_timestamp: 1,
      timestamp: 2,
      op: 'http.client',
      description: 'GET https://x/api/products',
      data: {
        url: 'https://x/api/products',
        type: 'fetch',
        'http.method': 'GET',
        'http.url': 'https://x/api/products',
        'url.full': 'https://x/api/products',
        'server.address': 'x',
        'http.response.status_code': 200,
      },
    });
    expect(push.description).toBe('DELETE https://x/api/push/devices/ExponentPushToken[abcd…]');
    expect(push.data).toEqual({ url: 'https://x/api/push/devices/ExponentPushToken[abcd…]', 'http.method': 'DELETE' });
    expect(other.description).toBe('Failed for [Filtered]');
  });

  test('the rest of a transaction is scrubbed as an error is', () => {
    const out = scrubTransaction(transaction());
    expect(out.transaction).toBe('orders/[id]');
    expect(out.user).toEqual({ id: 'installation-id' });
    expect(out.contexts).toEqual(transaction().contexts);
    expect(out.breadcrumbs).toEqual([{ category: 'touch', message: 'Touch event within element: Text', data: { path: [{ name: 'Text' }] } }]);
    expect(JSON.stringify(out)).not.toMatch(/sara|abcdefghijklmnop|guest-token|1\.2\.3\.4/i);
  });

  test('one decision per launch: a traced use sends every trace, the others none', () => {
    const traced = tracesSamplerFor(true);
    const untraced = tracesSamplerFor(false);
    expect([traced(), traced(), traced()]).toEqual([1, 1, 1]);
    expect([untraced(), untraced(), untraced()]).toEqual([0, 0, 0]);
  });
});
