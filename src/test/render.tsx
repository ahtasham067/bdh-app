// Rendering screens in tests: a fresh query client (no retries), safe areas, and the fetch stand-in
// answering by path.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

const clients: QueryClient[] = [];

// A query's garbage-collection timer (gcTime, up to days) would keep Jest running after the test.
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

export function testQueryClient(): QueryClient {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
  clients.push(client);
  return client;
}

/** The providers every screen needs, around `ui` (also for a rerender with new route params). */
export function withProviders(ui: ReactElement, client: QueryClient): ReactElement {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </SafeAreaProvider>
  );
}

export async function renderWithProviders(ui: ReactElement, client = testQueryClient()) {
  const result = await render(withProviders(ui, client));
  return { ...result, client };
}

/** A request the stand-in received: its path and query, method, headers and JSON body. */
export interface Served {
  url: URL;
  method: string;
  headers: Headers;
  body: unknown;
}

/** An answer with its own status (and headers), for refusals and server errors. */
export class Reply {
  constructor(
    readonly status: number,
    readonly body: unknown,
    readonly headers: Record<string, string> = {},
  ) {}
}

export const reply = (status: number, body: unknown, headers?: Record<string, string>) => new Reply(status, body, headers);

/** Thrown by an answer: the request never reaches a server (no connection). */
export const networkDown = () => {
  throw new TypeError('Network request failed');
};

type Answer = unknown | ((url: URL, request: Served) => unknown);

let served: Served[] = [];

/** Every request since the last serveApi(), with its body. */
export const servedRequests = (): Served[] => served;

/**
 * Answers fetches by path (first matching prefix; a route may start with the method, "POST /api/orders");
 * anything else is a 404. An answer may be a Reply (a status), a function that throws (no
 * connection), or a function returning a promise (an answer held until the test lets it go). Returns
 * the URLs asked; servedRequests() has the bodies.
 */
export function serveApi(routes: Record<string, Answer>): URL[] {
  const calls: URL[] = [];
  served = [];
  global.fetch = jest.fn(async (request: Request) => {
    const url = new URL(request.url);
    const text = request.method === 'GET' ? '' : await request.clone().text();
    const entry: Served = { url, method: request.method, headers: request.headers, body: text ? (JSON.parse(text) as unknown) : undefined };
    calls.push(url);
    served.push(entry);
    const pathOf = (route: string) => route.replace(/^(GET|POST|DELETE|PUT|PATCH) /, '');
    const methodFits = (route: string) => !/^(GET|POST|DELETE|PUT|PATCH) /.test(route) || route.startsWith(`${request.method} `);
    const match = Object.keys(routes)
      .filter(methodFits)
      .sort((a, b) => pathOf(b).length - pathOf(a).length || Number(/^[A-Z]+ /.test(b)) - Number(/^[A-Z]+ /.test(a)))
      .find((route) => {
        const path = pathOf(route);
        return url.pathname === path || url.pathname.startsWith(`${path}/`) || (path.includes('?') && `${url.pathname}${url.search}`.startsWith(path));
      });
    if (!match) return new Response(JSON.stringify({ status: 404, error: 'Not Found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
    const answer = routes[match];
    const body: unknown = typeof answer === 'function' ? await (answer as (url: URL, request: Served) => unknown)(url, entry) : answer;
    if (body instanceof Reply) {
      const status = body.status;
      const payload = status === 204 ? null : JSON.stringify(body.body);
      return new Response(payload, { status, headers: { 'Content-Type': 'application/json', ...body.headers } });
    }
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as unknown as typeof fetch;
  return calls;
}

export const page = (products: unknown[], totalPages = 1) => ({ products, pagination: { currentPage: 1, totalPages, totalCount: products.length } });
