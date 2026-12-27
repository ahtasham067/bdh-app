// The Category and Brand screens (/categories/<slug>, /brands/<slug>) before their list: loading, a
// server error with Try again, offline with nothing saved, and not found (TEST_PLAN "Screen states").
import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, screen, userEvent } from '@testing-library/react-native';

import { isRetryable } from '@/api/errors';
import { queryKeys } from '@/api/queries';
import { OFFLINE_NOTHING } from '@/components/ui/States';
import { notebook } from '@/test/fixtures';
import { page, renderWithProviders, reply, serveApi, testQueryClient } from '@/test/render';

import CategoryScreen from '../../../../app/(tabs)/(categories)/categories/[slug]';
import BrandScreen from '../../../../app/(tabs)/(home)/brands/[slug]';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  router: { push: jest.fn(), replace: jest.fn(), setParams: jest.fn(), back: jest.fn(), navigate: jest.fn(), canGoBack: () => true },
}));
const { router } = jest.requireMock('expo-router') as { router: Record<'push' | 'replace', jest.Mock> };

const stationery = { id: 1, name: 'Stationery', description: 'Pens, notebooks and more' };
const artSupplies = { id: 2, name: 'Art Supplies', description: 'Paints and brushes' };
const dollar = {
  id: 4,
  name: 'Dollar',
  slug: 'dollar',
  description: null,
  productCount: 12,
  active: true,
  categories: [{ name: 'Stationery', productCount: 12 }],
};

const SERVER_ERROR = (action: string) => `Something went wrong on our end while trying to ${action}. Please try again in a moment.`;
const NOT_FOUND = "We couldn't find what you're looking for. It may have been removed.";
const asked = (urls: URL[], path: string) => urls.filter((url) => url.pathname === path).length;

/** A saved list, fresh as the app keeps categories (an hour, src/offline/cachePolicy.ts). */
function freshSaved(list: unknown[]) {
  const client = testQueryClient();
  client.setQueryDefaults(queryKeys.categories(), { staleTime: 60 * 60 * 1000 });
  client.setQueryData(queryKeys.categories(), list);
  return client;
}

beforeEach(() => {
  router.push.mockReset();
  router.replace.mockReset();
});
afterEach(() =>
  act(async () => {
    onlineManager.setOnline(true);
    focusManager.setFocused(undefined);
  }),
);

describe('the Category screen', () => {
  beforeEach(() => {
    mockParams = { slug: 'stationery' };
  });

  test('the skeleton while the categories are on their way, then the list', async () => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    serveApi({
      '/api/categories': async () => {
        await held;
        return [stationery];
      },
      '/api/products': page([notebook]),
      '/api/brands': [],
    });
    try {
      await renderWithProviders(<CategoryScreen />);
      expect(screen.getByTestId('category-loading')).toBeOnTheScreen();
      await act(async () => answer());
      expect(await screen.findByText('Pens, notebooks and more')).toBeOnTheScreen();
    } finally {
      answer();
    }
  });

  test("a 500 gives the website's message with Try again, which shows the category's list", async () => {
    let calls = 0;
    serveApi({
      '/api/categories': () => (calls++ === 0 ? reply(500, { error: 'Internal Server Error' }) : [stationery]),
      '/api/products': page([notebook]),
      '/api/brands': [],
    });
    await renderWithProviders(<CategoryScreen />);
    expect(await screen.findByText(SERVER_ERROR('load the category'))).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Pens, notebooks and more')).toBeOnTheScreen();
    expect(await screen.findByText('Showing 1 product')).toBeOnTheScreen();
  });

  test('offline with nothing saved: the offline words, and no request', async () => {
    const urls = serveApi({ '/api/categories': [stationery] });
    await act(async () => onlineManager.setOnline(false));
    await renderWithProviders(<CategoryScreen />);
    expect(await screen.findByText(OFFLINE_NOTHING)).toBeOnTheScreen();
    expect(asked(urls, '/api/categories')).toBe(0);
  });

  test('a slug the answer lacks: not found, and Browse all products opens the list', async () => {
    mockParams = { slug: 'gone' };
    serveApi({ '/api/categories': [stationery] });
    await renderWithProviders(<CategoryScreen />);
    expect(await screen.findByText(NOT_FOUND)).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Browse all products' }));
    expect(router.replace).toHaveBeenCalledWith('/products');
  });

  describe('a slug the saved list lacks (a category added since): asked about once more', () => {
    const savedWithout = () => freshSaved([stationery]);

    beforeEach(() => {
      mockParams = { slug: 'art-supplies' };
    });

    test('the server has it: the skeleton, then its list', async () => {
      // The answer waits until the skeleton has been seen, so a quick one can't take it first.
      let answer = () => {};
      const held = new Promise<void>((resolve) => (answer = resolve));
      const urls = serveApi({
        '/api/categories': async () => {
          await held;
          return [stationery, artSupplies];
        },
        '/api/products': page([notebook]),
        '/api/brands': [],
      });
      try {
        await renderWithProviders(<CategoryScreen />, savedWithout());
        expect(screen.getByTestId('category-loading')).toBeOnTheScreen();
        expect(screen.queryByText(NOT_FOUND)).toBeNull();
        await act(async () => answer());
        expect(await screen.findByText('Paints and brushes')).toBeOnTheScreen();
        expect(asked(urls, '/api/categories')).toBe(1);
      } finally {
        answer();
      }
    });

    test('the answer lacks it too: not found, after one request', async () => {
      const urls = serveApi({ '/api/categories': [stationery] });
      await renderWithProviders(<CategoryScreen />, savedWithout());
      expect(await screen.findByText(NOT_FOUND)).toBeOnTheScreen();
      expect(asked(urls, '/api/categories')).toBe(1);
    });

    test('the answer fails: the error with Try again, not "not found"', async () => {
      serveApi({ '/api/categories': reply(500, { error: 'Internal Server Error' }) });
      await renderWithProviders(<CategoryScreen />, savedWithout());
      expect(await screen.findByText(SERVER_ERROR('load the category'))).toBeOnTheScreen();
      expect(screen.queryByText(NOT_FOUND)).toBeNull();
    });

    test('the ask fails while the app is in the background: asked once, not over and over, with the skeleton', async () => {
      const client = savedWithout();
      // The app's own retries (src/offline/queryClient.ts), quicker: they wait while the app isn't focused.
      client.setQueryDefaults(queryKeys.categories(), { retry: (count, error) => count < 2 && isRetryable(error), retryDelay: 30 });
      const urls = serveApi({ '/api/categories': reply(500, { error: 'Internal Server Error' }) });
      await act(async () => focusManager.setFocused(false));
      await renderWithProviders(<CategoryScreen />, client);
      await act(async () => new Promise((resolve) => setTimeout(resolve, 600)));
      expect(asked(urls, '/api/categories')).toBe(1);
      expect(screen.getByTestId('category-loading')).toBeOnTheScreen();
      expect(screen.queryByTestId('load-error')).toBeNull();
      // Back in front: the ask's two retries, then its error.
      await act(async () => focusManager.setFocused(true));
      expect(await screen.findByText(SERVER_ERROR('load the category'))).toBeOnTheScreen();
      expect(asked(urls, '/api/categories')).toBe(3);
    });

    test('offline: nothing to ask, so the offline words', async () => {
      const urls = serveApi({ '/api/categories': [stationery, artSupplies] });
      await act(async () => onlineManager.setOnline(false));
      await renderWithProviders(<CategoryScreen />, savedWithout());
      expect(await screen.findByText(OFFLINE_NOTHING)).toBeOnTheScreen();
      expect(screen.queryByText(NOT_FOUND)).toBeNull();
      expect(asked(urls, '/api/categories')).toBe(0);
    });
  });

  test('a slug the saved list has: its list at once, with no request for the categories', async () => {
    const urls = serveApi({ '/api/categories': [stationery], '/api/products': page([notebook]), '/api/brands': [] });
    await renderWithProviders(<CategoryScreen />, freshSaved([stationery]));
    expect(screen.getByText('Pens, notebooks and more')).toBeOnTheScreen();
    expect(screen.queryByTestId('category-loading')).toBeNull();
    expect(await screen.findByText('Showing 1 product')).toBeOnTheScreen();
    expect(asked(urls, '/api/categories')).toBe(0);
  });
});

describe('the Brand screen', () => {
  beforeEach(() => {
    mockParams = { slug: 'dollar' };
  });

  test('the skeleton while the brand is on its way, then its page', async () => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    serveApi({
      '/api/brands/dollar': async () => {
        await held;
        return dollar;
      },
      '/api/products': page([notebook]),
      '/api/categories': [stationery],
      '/api/brands': [dollar],
    });
    try {
      await renderWithProviders(<BrandScreen />);
      expect(screen.getByTestId('brand-loading')).toBeOnTheScreen();
      await act(async () => answer());
      expect(await screen.findByRole('header', { name: 'Dollar by category' })).toBeOnTheScreen();
    } finally {
      answer();
    }
  });

  test('a 404: not found', async () => {
    mockParams = { slug: 'gone' };
    serveApi({ '/api/brands/gone': reply(404, { error: 'Brand not found' }) });
    await renderWithProviders(<BrandScreen />);
    expect(await screen.findByText(NOT_FOUND)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  test("a 500 gives the website's message with Try again, which shows the brand's page", async () => {
    let calls = 0;
    serveApi({
      '/api/brands/dollar': () => (calls++ === 0 ? reply(500, { error: 'Internal Server Error' }) : dollar),
      '/api/products': page([notebook]),
      '/api/categories': [stationery],
      '/api/brands': [dollar],
    });
    await renderWithProviders(<BrandScreen />);
    expect(await screen.findByText(SERVER_ERROR('load the brand'))).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('header', { name: 'Dollar by category' })).toBeOnTheScreen();
  });

  test('offline with nothing saved: the offline words, and no request', async () => {
    const urls = serveApi({ '/api/brands/dollar': dollar });
    await act(async () => onlineManager.setOnline(false));
    await renderWithProviders(<BrandScreen />);
    expect(await screen.findByText(OFFLINE_NOTHING)).toBeOnTheScreen();
    expect(asked(urls, '/api/brands/dollar')).toBe(0);
  });
});
