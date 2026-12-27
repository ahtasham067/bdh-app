import { onlineManager } from '@tanstack/react-query';
import { act, screen, userEvent } from '@testing-library/react-native';

import { WishlistScreen } from '@/components/wishlist/WishlistScreen';
import { appStore } from '@/storage/kv';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';
import { notebook, sketchPad } from '@/test/fixtures';
import { renderWithProviders, serveApi } from '@/test/render';
import { addToWishlist, readWishlist } from '@/wishlist/wishlist';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
const { router } = jest.requireMock('expo-router') as { router: { navigate: jest.Mock } };

const gone = { id: 31, name: 'Water Colour Box', slug: 'water-colour-box', image: 'https://res.cloudinary.com/demo/image/upload/v1/bdh/water.jpg' };

beforeEach(() => {
  appStore.remove('wishlist');
  appStore.remove('cart');
});
afterEach(() => act(async () => onlineManager.setOnline(true)));

const save = () => {
  // Saved newest first: the gone box, the sketch pad, then the notebook on top.
  addToWishlist(gone);
  addToWishlist(sketchPad);
  addToWishlist(notebook);
};

test('saved products with today’s prices, out of stock, and one no longer sold', async () => {
  save();
  const urls = serveApi({ '/api/products': { products: [notebook, sketchPad] } });
  await renderWithProviders(<WishlistScreen />);
  expect(await screen.findByText('No longer available')).toBeOnTheScreen();
  expect(screen.getByText('3 saved products')).toBeOnTheScreen();
  const asked = urls.find((url) => url.pathname === '/api/products')!.searchParams;
  expect(asked.get('ids')?.split(',').sort()).toEqual(['11', '2', '31']);
  expect(asked.get('include_sizes')).toBe('true');
  expect(screen.getByTestId(`product-row-${notebook.id}`)).toBeOnTheScreen();
  expect(screen.getAllByText('Out of stock').length).toBeGreaterThan(0);
  await userEvent.press(screen.getByRole('button', { name: 'Remove Water Colour Box from wishlist' }));
  expect(readWishlist().map((entry) => entry.productId)).not.toContain(31);
  expect(screen.getByText(/Removed “Water Colour Box” from your wishlist./)).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Undo' }));
  expect(readWishlist().map((entry) => entry.productId)).toContain(31);
});

test('the website’s "Loading your wishlist..." while today’s prices are on their way', async () => {
  save();
  let answer = () => {};
  const held = new Promise<void>((resolve) => (answer = resolve));
  serveApi({
    '/api/products': async () => {
      await held;
      return { products: [notebook, sketchPad] };
    },
  });
  try {
    await renderWithProviders(<WishlistScreen />);
    expect(screen.getByText('Loading your wishlist...')).toBeOnTheScreen();
    expect(screen.getByLabelText('Loading your wishlist...')).toBeOnTheScreen();
    expect(screen.queryByTestId(`product-row-${notebook.id}`)).toBeNull();
    await act(async () => answer());
    expect(await screen.findByTestId(`product-row-${notebook.id}`)).toBeOnTheScreen();
    expect(screen.queryByText('Loading your wishlist...')).toBeNull();
  } finally {
    answer();
  }
});

test('the heart takes a product off, with Undo', async () => {
  save();
  serveApi({ '/api/products': { products: [notebook, sketchPad] } });
  await renderWithProviders(<WishlistScreen />);
  await userEvent.press(await screen.findByRole('button', { name: `Remove ${notebook.name} from wishlist` }));
  expect(screen.getByText(/Removed “Red Notebook” from your wishlist./)).toBeOnTheScreen();
  expect(screen.getByText('2 saved products')).toBeOnTheScreen();
});

test('empty: the heart, the words and Back to shopping', async () => {
  serveApi({});
  await renderWithProviders(<WishlistScreen />);
  expect(screen.getByText('Your wishlist is empty')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Back to shopping' }));
  expect(router.navigate).toHaveBeenCalledWith('/products');
});

test('offline: the saved entries as saved, nothing marked gone', async () => {
  save();
  const urls = serveApi({ '/api/products': { products: [] } });
  await act(async () => onlineManager.setOnline(false));
  await renderWithProviders(<WishlistScreen />);
  expect(screen.getByTestId('wishlist-saved-31')).toBeOnTheScreen();
  expect(screen.queryByText('No longer available')).toBeNull();
  expect(urls).toHaveLength(0);
});

test('prices that can’t be loaded: the message with Try again, the entries still listed', async () => {
  save();
  global.fetch = jest.fn(
    async () => new Response(JSON.stringify({ error: 'Down' }), { status: 503, headers: { 'Content-Type': 'application/json' } }),
  ) as unknown as typeof fetch;
  await renderWithProviders(<WishlistScreen />);
  expect(await screen.findByRole('button', { name: 'Try again' }, { timeout: 15000 })).toBeOnTheScreen();
  expect(screen.getByTestId('wishlist-saved-2')).toBeOnTheScreen();
  expect(screen.queryByText('No longer available')).toBeNull();
});

describe('what VoiceOver and TalkBack are told', () => {
  const said = watchAnnouncements();

  test('Remove and the heart say the same words; the Undo notice says nothing', async () => {
    save();
    serveApi({ '/api/products': { products: [notebook, sketchPad] } });
    await renderWithProviders(<WishlistScreen />);
    await userEvent.press(await screen.findByRole('button', { name: 'Remove Water Colour Box from wishlist' }));
    await settleAnnouncements();
    await userEvent.press(screen.getByRole('button', { name: `Remove ${notebook.name} from wishlist` }));
    await settleAnnouncements();
    expect(screen.getByText(/Removed “Red Notebook” from your wishlist./)).toBeOnTheScreen();
    expect(said()).toEqual(['Water Colour Box removed from your wishlist', 'Red Notebook removed from your wishlist']);
  });

  test('prices that can’t be loaded: the message is said, without Try again', async () => {
    save();
    global.fetch = jest.fn(
      async () => new Response(JSON.stringify({ error: 'Down' }), { status: 503, headers: { 'Content-Type': 'application/json' } }),
    ) as unknown as typeof fetch;
    await renderWithProviders(<WishlistScreen />);
    await screen.findByRole('button', { name: 'Try again' }, { timeout: 15000 });
    await settleAnnouncements();
    expect(said()).toHaveLength(1);
    expect(said()[0]).not.toMatch(/Try again/);
    expect(said()[0]).toMatch(/Please try again in a moment\.$/);
  });
});
