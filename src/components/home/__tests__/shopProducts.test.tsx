import { onlineManager } from '@tanstack/react-query';
import { act, screen, userEvent } from '@testing-library/react-native';

import { ShopProducts } from '@/components/home/ShopProducts';
import { NOT_SAVED } from '@/components/ui/States';
import { appStore } from '@/storage/kv';
import { geometryBox, notebook } from '@/test/fixtures';
import { networkDown, page, renderWithProviders, reply, serveApi, servedRequests, testQueryClient } from '@/test/render';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));

beforeEach(() => appStore.remove('product_view'));
afterEach(() => act(async () => onlineManager.setOnline(true)));

/** The Home list's query key with no filters (src/api/queries.ts queryKeys.list). */
const HOME_LIST = ['list', {}];
/** The search field's placeholder (src/components/ui/SearchField.tsx). */
const PLACEHOLDER = 'Search products...';

test('loading: the skeleton cards while the first page is asked', async () => {
  let answer!: () => void;
  const held = new Promise<void>((resolve) => (answer = resolve));
  serveApi({
    '/api/products': async () => {
      await held;
      return page([]);
    },
  });
  await renderWithProviders(<ShopProducts categories={[]} />);
  expect(screen.getByTestId('products-loading')).toBeOnTheScreen();
  // Answered at the end, so the request's 15 s time-out doesn't outlive the test.
  await act(async () => answer());
});

test('success: the products, their count, and the request the website makes', async () => {
  serveApi({ '/api/products': page([notebook, geometryBox]) });
  await renderWithProviders(<ShopProducts categories={[]} />);
  expect(await screen.findByText('Showing 2 of 2 products')).toBeOnTheScreen();
  expect(screen.getByText(notebook.name)).toBeOnTheScreen();
  const asked = servedRequests()[0];
  expect(asked.url.pathname).toBe('/api/products');
  expect(Object.fromEntries(asked.url.searchParams)).toEqual({ page: '1', perPage: '20', include_sizes: 'true' });
  expect(asked.headers.get('X-App-Platform')).toMatch(/^(ios|android)$/);
  expect(asked.headers.get('Accept')).toBe('application/json');
});

test('empty: the website’s "No products found in this category", no count, not an error', async () => {
  serveApi({ '/api/products': page([]) });
  await renderWithProviders(<ShopProducts categories={[]} />);
  expect(await screen.findByText('No products found in this category')).toBeOnTheScreen();
  expect(screen.queryByText(/^Showing /)).toBeNull();
  expect(screen.queryByTestId('load-error')).toBeNull();
});

test('empty for a search: the website’s search wording', async () => {
  serveApi({ '/api/products': page([]) });
  await renderWithProviders(<ShopProducts categories={[]} />);
  await screen.findByText('No products found in this category');
  await userEvent.type(screen.getByPlaceholderText(PLACEHOLDER), 'zzz');
  expect(await screen.findByText('No products found matching your search')).toBeOnTheScreen();
});

test('offline with products on the phone: they show, no error', async () => {
  const client = testQueryClient();
  client.setQueryData(HOME_LIST, { pages: [page([notebook])], pageParams: [1] });
  serveApi({ '/api/products': networkDown });
  await act(async () => onlineManager.setOnline(false));
  await renderWithProviders(<ShopProducts categories={[]} />, client);
  expect(screen.getByText(notebook.name)).toBeOnTheScreen();
  expect(screen.queryByTestId('load-error')).toBeNull();
});

test('offline with nothing on the phone: the list is not saved (not an error)', async () => {
  serveApi({ '/api/products': networkDown });
  await act(async () => onlineManager.setOnline(false));
  await renderWithProviders(<ShopProducts categories={[]} />);
  expect(screen.getByText(NOT_SAVED)).toBeOnTheScreen();
  expect(screen.queryByTestId('load-error')).toBeNull();
});

test('online but no server answers: the shop can’t be reached (not "check your internet"), with Retry', async () => {
  let down = true;
  serveApi({ '/api/products': () => (down ? networkDown() : page([notebook])) });
  await renderWithProviders(<ShopProducts categories={[]} />);
  expect(await screen.findByText("We couldn't reach the shop to load the products. Please try again in a moment.")).toBeOnTheScreen();
  expect(screen.queryByText(/check your internet connection/)).toBeNull();
  down = false;
  await userEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText(notebook.name)).toBeOnTheScreen();
});

test('the Wi-Fi forwarder with no test stack behind it (502): the shop can’t be reached', async () => {
  serveApi({ '/api/products': reply(502, { message: "The website's test stack isn't running on this computer.", code: 'test_stack_not_running' }) });
  await renderWithProviders(<ShopProducts categories={[]} />);
  expect(await screen.findByText("We couldn't reach the shop to load the products. Please try again in a moment.")).toBeOnTheScreen();
});

test('a server error: the website’s words for it', async () => {
  serveApi({ '/api/products': reply(500, { status: 500, error: 'Internal Server Error' }) });
  await renderWithProviders(<ShopProducts categories={[]} />);
  expect(await screen.findByText('Something went wrong on our end while trying to load the products. Please try again in a moment.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
});

test('an answer the app can’t read: said so, not an empty list', async () => {
  serveApi({ '/api/products': { items: [] } });
  await renderWithProviders(<ShopProducts categories={[]} />);
  expect(await screen.findByText("We got an answer we didn't expect while trying to load the products. Please try again in a moment.")).toBeOnTheScreen();
  expect(screen.queryByText(/^No products found/)).toBeNull();
});

test('a page whose products miss their id or name is unreadable too', async () => {
  serveApi({ '/api/products': page([{ name: 'No id' }]) });
  await renderWithProviders(<ShopProducts categories={[]} />);
  expect(await screen.findByText("We got an answer we didn't expect while trying to load the products. Please try again in a moment.")).toBeOnTheScreen();
});
