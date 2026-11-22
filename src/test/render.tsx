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

export async function renderWithProviders(ui: ReactElement, client = testQueryClient()) {
  const result = await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={client}>{ui}</QueryClientProvider>
    </SafeAreaProvider>,
  );
  return { ...result, client };
}

type Answer = unknown | ((url: URL) => unknown);

/** Answers fetches by path (first matching prefix); anything else is a 404. Returns the calls made. */
export function serveApi(routes: Record<string, Answer>): URL[] {
  const calls: URL[] = [];
  global.fetch = jest.fn(async (request: Request) => {
    const url = new URL(request.url);
    calls.push(url);
    const match = Object.keys(routes)
      .sort((a, b) => b.length - a.length)
      .find((path) => url.pathname === path || url.pathname.startsWith(`${path}/`) || (path.includes('?') && `${url.pathname}${url.search}`.startsWith(path)));
    if (!match) return new Response(JSON.stringify({ status: 404, error: 'Not Found' }), { status: 404, headers: { 'Content-Type': 'application/json' } });
    const answer = routes[match];
    const body = typeof answer === 'function' ? (answer as (url: URL) => unknown)(url) : answer;
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as unknown as typeof fetch;
  return calls;
}

export const page = (products: unknown[], totalPages = 1) => ({ products, pagination: { currentPage: 1, totalPages, totalCount: products.length } });
