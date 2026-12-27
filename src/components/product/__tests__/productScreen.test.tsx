import * as Sentry from '@sentry/react-native';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { Image } from 'expo-image';
import { Platform, Pressable, Share, StyleSheet, Text } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { NetworkError } from '@/api/errors';
import { queryKeys } from '@/api/queries';
import { readCart } from '@/cart/cart';
import { OptionsSheetProvider } from '@/components/product/OptionsSheet';
import { useOpenOptions } from '@/components/product/optionsContext';
import { Gallery, pictureLabel } from '@/components/product/Gallery';
import { missingLabel } from '@/components/product/usePurchase';
import { OFFLINE_NOTHING } from '@/components/ui/States';
import { appStore } from '@/storage/kv';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';
import { bulkBox, markerSet, notebook, pencil, pictures } from '@/test/fixtures';
import { networkDown, renderWithProviders, reply, serveApi, testQueryClient, withProviders } from '@/test/render';

import ProductScreen, { whatsappMessage } from '../../../../app/products/[slug]';

let mockSlug = 'cafe-creme-pencil';
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ slug: mockSlug }),
  router: { push: jest.fn(), replace: jest.fn(), navigate: jest.fn(), back: jest.fn(), canGoBack: () => true },
}));
const { router } = jest.requireMock('expo-router') as { router: Record<'push' | 'replace' | 'navigate', jest.Mock> };

beforeEach(() => {
  appStore.remove('cart');
  Object.values(router).forEach((fn) => typeof fn === 'function' && 'mockReset' in fn && fn.mockReset());
});
// Online again only after jest.setup's accessibility audit, which runs first among the file's hooks, so
// the audit sees an offline test's own screen, not the next state.
afterEach(() => act(async () => onlineManager.setOnline(true)));

const layout = (testID: string) => fireEvent(screen.getByTestId(testID), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 320 } } });

test('a product with several colors: Add to cart waits for the color, then adds it to the cart', async () => {
  mockSlug = 'cafe-creme-pencil';
  serveApi({
    '/api/products/by-slug/cafe-creme-pencil': {
      ...pencil,
      brand: { id: 4, name: 'Dollar', slug: 'dollar' },
      description: '- Smooth graphite\n- Sharpens cleanly',
    },
    '/api/products/9/related': { success: true, data: [notebook] },
    '/api/settings': {},
  });
  await renderWithProviders(<ProductScreen />);
  // The screen's title and the page's heading.
  expect(await screen.findAllByRole('header', { name: 'Café Crème Pencil' })).toHaveLength(2);
  expect(screen.getByText('Smooth graphite')).toBeOnTheScreen();
  const add = screen.getByTestId('add-to-cart');
  expect(add).toHaveTextContent('Choose color');
  expect(add).toBeDisabled();
  await userEvent.press(screen.getByRole('button', { name: 'Blue' }));
  expect(screen.getByTestId('add-to-cart')).toHaveTextContent('Add to cart');
  await userEvent.press(screen.getByRole('button', { name: 'One more' }));
  await userEvent.press(screen.getByTestId('add-to-cart'));
  expect(readCart()).toEqual([expect.objectContaining({ id: 9, color: 'Blue', quantity: 2 })]);
  expect(screen.getByTestId('add-to-cart')).toHaveTextContent('Added to cart');
  expect(await screen.findByTestId('related-products')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('link', { name: 'Dollar' }));
  expect(router.navigate).toHaveBeenCalledWith('/brands/dollar');
  // The category opens its list, as the website's breadcrumb does.
  await userEvent.press(screen.getByRole('link', { name: 'Stationery' }));
  expect(router.navigate).toHaveBeenLastCalledWith('/categories/stationery');
  // Each link reaches 48 × 48 whatever its name's length: its least size plus its slop.
  for (const id of ['product-category-link', 'product-brand-link']) {
    const link = screen.getByTestId(id);
    const { minHeight, minWidth } = StyleSheet.flatten(link.props.style) as { minHeight: number; minWidth: number };
    expect(minHeight + link.props.hitSlop.top + link.props.hitSlop.bottom).toBeGreaterThanOrEqual(48);
    expect(minWidth + link.props.hitSlop.left + link.props.hitSlop.right).toBeGreaterThanOrEqual(48);
  }
});

test('sizes: nothing is chosen for the customer while there are two; the price reads From', async () => {
  mockSlug = 'marker-set';
  serveApi({ '/api/products/by-slug/marker-set': markerSet, '/api/products/5/related': { data: [] }, '/api/settings': {} });
  await renderWithProviders(<ProductScreen />);
  expect(await screen.findByText('Choose a size to see its stock')).toBeOnTheScreen();
  expect(screen.getByTestId('add-to-cart')).toHaveTextContent('Choose size');
  expect(screen.getByText('From')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: /^Large/ }));
  expect(screen.getByTestId('picker-price')).toHaveTextContent('₨260');
  expect(screen.getByTestId('add-to-cart')).toHaveTextContent('Add to cart');
  expect(await screen.findByText('No related products found.')).toBeOnTheScreen();
});

test('bulk starts at its minimum and − stops there', async () => {
  mockSlug = 'eraser-box';
  serveApi({ '/api/products/by-slug/eraser-box': bulkBox, '/api/products/13/related': { data: [] }, '/api/settings': {} });
  await renderWithProviders(<ProductScreen />);
  await userEvent.press(await screen.findByRole('button', { name: /^Bulk \(12\+\)/ }));
  expect(screen.getByLabelText('Quantity 12 pieces')).toBeOnTheScreen();
  // The picker's quantity is not typed (only the cart's lines are).
  expect(screen.queryByTestId('quantity-input')).toBeNull();
  expect(screen.getByRole('button', { name: 'One less' })).toBeDisabled();
  expect(screen.getByText('Bulk price per piece, for 12 pieces or more')).toBeOnTheScreen();
});

test('a product that is gone: the owner’s words and the 404 buttons', async () => {
  mockSlug = 'gone';
  serveApi({});
  await renderWithProviders(<ProductScreen />);
  expect(await screen.findByText('Product not found')).toBeOnTheScreen();
  expect(screen.getByText('This product is no longer available.')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Shop products' }));
  expect(router.replace).toHaveBeenCalledWith('/products');
  await userEvent.press(screen.getByRole('button', { name: 'Go to the home page' }));
  expect(router.replace).toHaveBeenCalledWith('/');
});

test('the gallery: counter, zoom hint, and the large view that wraps around', async () => {
  await renderWithProviders(<Gallery name="Pencil" category="Stationery" image={pictures(5)[0].url} images={pictures(5)} />);
  await act(async () => layout('product-gallery'));
  expect(screen.getByTestId('gallery-counter')).toHaveTextContent('1 / 5');
  expect(screen.getByLabelText('Image 1 / 5')).toBeOnTheScreen();
  expect(screen.getByTestId('gallery-zoom-hint')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('imagebutton', { name: 'Pencil, image 1 of 5' }));
  expect(screen.getByRole('header', { name: 'Pencil, image 1 of 5' })).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Previous image' }));
  expect(screen.getByRole('header', { name: 'Pencil, image 5 of 5' })).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Next image' }));
  expect(screen.getByRole('header', { name: 'Pencil, image 1 of 5' })).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(screen.queryByTestId('gallery-large')).toBeNull();
});

test('one picture: no counter, but the hint and the large view', async () => {
  await renderWithProviders(<Gallery name="Pencil" image={pictures(1)[0].url} />);
  await act(async () => layout('product-gallery'));
  expect(screen.queryByTestId('gallery-counter')).toBeNull();
  expect(screen.getByTestId('gallery-zoom-hint')).toBeOnTheScreen();
  expect(screen.getByRole('imagebutton', { name: 'Pencil' })).toBeOnTheScreen();
});

test('no picture: the placeholder, no hint and nothing to open', async () => {
  await renderWithProviders(<Gallery name="Pencil" image={null} />);
  expect(screen.getByTestId('gallery-none')).toBeOnTheScreen();
  expect(screen.queryByTestId('gallery-zoom-hint')).toBeNull();
  expect(screen.queryByRole('imagebutton')).toBeNull();
  expect(pictureLabel('Pencil', 1, 5)).toBe('Pencil, image 2 of 5');
});

// The gallery's pager, set out at 320 points with its first two pictures drawn (FlatList draws the rest
// as they come near).
type Host = ReturnType<typeof screen.getByTestId>;
const nodesIn = (node: Host | string, keep: (node: Host) => boolean): Host[] =>
  typeof node === 'string' ? [] : [...(keep(node) ? [node] : []), ...node.children.flatMap((child) => nodesIn(child, keep))];
const nodesWithin = (testID: string, keep: (node: Host) => boolean) => nodesIn(screen.getByTestId(testID), keep);
/** The photos (expo-image views) inside an element. */
const photosIn = (testID: string) => nodesWithin(testID, (node) => node.type === 'ViewManagerAdapter_ExpoImage');
/** The kind's drawing (the placeholder's paths) inside an element. */
const drawingIn = (testID: string) => nodesWithin(testID, (node) => typeof node.props.d === 'string');
const showPicture = (index: number) =>
  fireEvent.scroll(screen.getByTestId('gallery-pager'), {
    nativeEvent: { contentOffset: { x: 320 * index, y: 0 }, contentSize: { width: 1600, height: 320 }, layoutMeasurement: { width: 320, height: 320 } },
  });
const pencilGallery = (images = pictures(5)) => <Gallery name="Pencil" category="Stationery" image={images[0].url} images={images} />;
async function renderGallery() {
  const shown = await renderWithProviders(pencilGallery());
  await act(async () => layout('product-gallery'));
  await act(async () => layout('gallery-pager'));
  await act(async () => fireEvent(screen.getByTestId('gallery-pager'), 'contentSizeChange', 1600, 320));
  await waitFor(() => expect(screen.getByTestId('gallery-picture-1')).toBeOnTheScreen());
  return shown;
}
const sourceOf = (photo: Host) => JSON.stringify(photo.props.source);
/** What expo-image sends when a photo has loaded (a new object each time: it adds to the event). */
const loadedEvent = () => ({ nativeEvent: { cacheType: 'none', source: { url: 'x', width: 640, height: 640, mediaType: null } } });

// TEST_PLAN "Pictures: missing files and old-site": the placeholder in its slot, no zoom hint, the counter
// unchanged, no error text and no Sentry event.
test('picture 2 of 5 fails: the placeholder in its slot, no zoom hint while it shows, still "2 / 5"', async () => {
  jest.mocked(Sentry.captureException).mockClear();
  jest.mocked(Sentry.captureMessage).mockClear();
  await renderGallery();
  await fireEvent(photosIn('gallery-picture-1')[0], 'error', { nativeEvent: { error: 'HTTP 404' } });
  expect(photosIn('gallery-picture-1')).toHaveLength(0);
  expect(drawingIn('gallery-picture-1').length).toBeGreaterThan(0);
  // Picture 1 is the one in view, and it has its hint.
  expect(screen.getByTestId('gallery-zoom-hint')).toBeOnTheScreen();
  await act(async () => showPicture(1));
  expect(screen.getByTestId('gallery-counter')).toHaveTextContent('2 / 5');
  expect(screen.queryByTestId('gallery-zoom-hint')).toBeNull();
  // The large view shows the placeholder in that picture's place, and the next picture's photo.
  await userEvent.press(screen.getByRole('imagebutton', { name: 'Pencil, image 2 of 5' }));
  expect(screen.getByRole('header', { name: 'Pencil, image 2 of 5' })).toBeOnTheScreen();
  expect(photosIn('gallery-large')).toHaveLength(0);
  expect(drawingIn('gallery-large').length).toBeGreaterThan(0);
  await userEvent.press(screen.getByRole('button', { name: 'Next image' }));
  expect(photosIn('gallery-large')).toHaveLength(1);
  await userEvent.press(screen.getByRole('button', { name: 'Close' }));
  await act(async () => showPicture(0));
  expect(screen.getByTestId('gallery-counter')).toHaveTextContent('1 / 5');
  expect(screen.getByTestId('gallery-zoom-hint')).toBeOnTheScreen();
  expect(Sentry.captureException).not.toHaveBeenCalled();
  expect(Sentry.captureMessage).not.toHaveBeenCalled();
});

// "No retry loop (one request per screen visit)": the pager draws only the cells near the one in view,
// so a cell swiped far away is drawn anew when it comes back.
test('a failed picture isn’t asked for again when its cell is drawn anew (a swipe to 5 and back)', async () => {
  await renderGallery();
  await fireEvent(photosIn('gallery-picture-1')[0], 'error', { nativeEvent: { error: 'HTTP 404' } });
  for (const index of [2, 3, 4]) await act(async () => showPicture(index));
  await waitFor(() => expect(screen.queryByTestId('gallery-picture-1')).toBeNull());
  for (const index of [3, 2, 1]) await act(async () => showPicture(index));
  await waitFor(() => expect(screen.getByTestId('gallery-picture-1')).toBeOnTheScreen());
  expect(screen.getByTestId('gallery-counter')).toHaveTextContent('2 / 5');
  // Drawn anew with the placeholder, and no photo view (no request) for the file that failed.
  expect(photosIn('gallery-picture-1')).toHaveLength(0);
  expect(drawingIn('gallery-picture-1').length).toBeGreaterThan(0);
  expect(screen.queryByTestId('gallery-zoom-hint')).toBeNull();
});

test('the large copy of a picture the pager never drew fails: the placeholder there, not asked for again', async () => {
  jest.mocked(Sentry.captureException).mockClear();
  await renderGallery();
  await userEvent.press(screen.getByRole('imagebutton', { name: 'Pencil, image 1 of 5' }));
  await userEvent.press(screen.getByRole('button', { name: 'Previous image' }));
  expect(screen.getByRole('header', { name: 'Pencil, image 5 of 5' })).toBeOnTheScreen();
  const [large] = photosIn('gallery-large');
  expect(sourceOf(large)).toContain('p5.jpg');
  await fireEvent(large, 'error', { nativeEvent: { error: 'HTTP 404' } });
  expect(photosIn('gallery-large')).toHaveLength(0);
  expect(drawingIn('gallery-large').length).toBeGreaterThan(0);
  // Another picture and back: the copy that failed isn't asked for again.
  await userEvent.press(screen.getByRole('button', { name: 'Next image' }));
  expect(photosIn('gallery-large')).toHaveLength(1);
  await userEvent.press(screen.getByRole('button', { name: 'Previous image' }));
  expect(photosIn('gallery-large')).toHaveLength(0);
  await userEvent.press(screen.getByRole('button', { name: 'Close' }));
  // The pager's own (smaller) copy of picture 5 is still asked for, with its zoom hint.
  for (const index of [1, 2, 3, 4]) await act(async () => showPicture(index));
  await waitFor(() => expect(screen.getByTestId('gallery-picture-4')).toBeOnTheScreen());
  expect(photosIn('gallery-picture-4')).toHaveLength(1);
  expect(screen.getByTestId('gallery-zoom-hint')).toBeOnTheScreen();
  // Opened again from there: still the placeholder, and no new request for the large copy.
  await userEvent.press(screen.getByRole('imagebutton', { name: 'Pencil, image 5 of 5' }));
  expect(photosIn('gallery-large')).toHaveLength(0);
  expect(Sentry.captureException).not.toHaveBeenCalled();
});

// A refresh can bring the product back with its pictures in another order (a new cover comes first), or
// one fewer: what failed is the picture, not its place.
test('a new cover, then a picture deleted: a failure stays with its picture, not its place', async () => {
  const pics = pictures(5);
  const shown = await renderGallery();
  await fireEvent(photosIn('gallery-picture-1')[0], 'error', { nativeEvent: { error: 'HTTP 404' } });
  // Picture 5 is the cover now: p5, p1, p2, p3, p4.
  await shown.rerender(withProviders(pencilGallery(pics.map((picture, n) => ({ ...picture, isCover: n === 4 }))), shown.client));
  await act(async () => showPicture(1));
  await waitFor(() => expect(screen.getByTestId('gallery-picture-2')).toBeOnTheScreen());
  expect(photosIn('gallery-picture-1').map(sourceOf)).toEqual([expect.stringContaining('p1.jpg')]);
  expect(screen.getByTestId('gallery-zoom-hint')).toBeOnTheScreen();
  expect(photosIn('gallery-picture-2')).toHaveLength(0);
  expect(drawingIn('gallery-picture-2').length).toBeGreaterThan(0);
  // Picture 2 deleted (the cover back on p1): p3 takes the second place with its photo.
  await shown.rerender(withProviders(pencilGallery([pics[0], pics[2], pics[3], pics[4]]), shown.client));
  expect(photosIn('gallery-picture-1').map(sourceOf)).toEqual([expect.stringContaining('p3.jpg')]);
  expect(screen.getByTestId('gallery-zoom-hint')).toBeOnTheScreen();
  expect(screen.getByTestId('gallery-counter')).toHaveTextContent('2 / 4');
});

test('the next picture isn’t fetched ahead once it has failed', async () => {
  const prefetch = jest.spyOn(Image, 'prefetch').mockResolvedValue(true);
  try {
    const prefetched = (name: string) => prefetch.mock.calls.filter(([url]) => String(url).includes(name)).length;
    await renderGallery();
    // Picture 2 has loaded, so picture 3 is fetched ahead; then picture 3 fails.
    await act(async () => fireEvent(photosIn('gallery-picture-1')[0], 'load', loadedEvent()));
    expect(prefetched('p3.jpg')).toBe(1);
    await act(async () => showPicture(1));
    await waitFor(() => expect(screen.getByTestId('gallery-picture-2')).toBeOnTheScreen());
    await fireEvent(photosIn('gallery-picture-2')[0], 'error', { nativeEvent: { error: 'HTTP 404' } });
    // Away and back: picture 2 is drawn anew and loads again, and picture 3 isn't fetched again.
    for (const index of [2, 3, 4]) await act(async () => showPicture(index));
    await waitFor(() => expect(screen.queryByTestId('gallery-picture-1')).toBeNull());
    for (const index of [3, 2, 1]) await act(async () => showPicture(index));
    await waitFor(() => expect(screen.getByTestId('gallery-picture-1')).toBeOnTheScreen());
    await act(async () => fireEvent(photosIn('gallery-picture-1')[0], 'load', loadedEvent()));
    expect(prefetched('p3.jpg')).toBe(1);
  } finally {
    prefetch.mockRestore();
  }
});

// TEST_PLAN "Pictures: accessibility": with Reduce Motion the pictures change without sliding.
describe('Reduce Motion', () => {
  afterEach(() => jest.mocked(useReducedMotion).mockReturnValue(false));

  test('off: the pager slides and settles at the normal speed', async () => {
    await renderGallery();
    expect(screen.getByTestId('gallery-pager').props.decelerationRate).toBe('normal');
  });

  test('on: the pager stops at once; the large view swaps its one picture without sliding', async () => {
    jest.mocked(useReducedMotion).mockReturnValue(true);
    await renderGallery();
    expect(screen.getByTestId('gallery-pager').props.decelerationRate).toBe('fast');
    await userEvent.press(screen.getByRole('imagebutton', { name: 'Pencil, image 1 of 5' }));
    // No pager in the large view (nothing that scrolls): Next puts the next picture in place at once.
    expect(nodesWithin('gallery-large', (node) => node.type === 'RCTScrollView')).toHaveLength(0);
    expect(photosIn('gallery-large').map((photo) => JSON.stringify(photo.props.source))).toEqual([expect.stringContaining('p1.jpg')]);
    await userEvent.press(screen.getByRole('button', { name: 'Next image' }));
    expect(photosIn('gallery-large').map((photo) => JSON.stringify(photo.props.source))).toEqual([expect.stringContaining('p2.jpg')]);
    await userEvent.press(screen.getByRole('button', { name: 'Previous image' }));
    expect(photosIn('gallery-large').map((photo) => JSON.stringify(photo.props.source))).toEqual([expect.stringContaining('p1.jpg')]);
  });
});

function OpenButton({ onAdded }: { onAdded: () => void }) {
  const open = useOpenOptions();
  return (
    <Pressable
      accessibilityRole="button"
      style={{ minHeight: 48 }}
      onPress={() => open({ product: { ...pencil, colors: pencil.colors!.slice(0, 2) }, onAdded })}
    >
      <Text>Open options</Text>
    </Pressable>
  );
}

test('the options sheet: cover, name, price, the picker; it closes once the item is in', async () => {
  serveApi({ '/api/products/9': { ...pencil, colors: pencil.colors!.slice(0, 2) } });
  const onAdded = jest.fn();
  await renderWithProviders(
    <OptionsSheetProvider>
      <OpenButton onAdded={onAdded} />
    </OptionsSheetProvider>,
  );
  await userEvent.press(screen.getByRole('button', { name: 'Open options' }));
  expect(await screen.findByTestId('picker-price')).toHaveTextContent('₨25');
  expect(screen.getByRole('header', { name: 'Choose color' })).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Red' }));
  await userEvent.press(screen.getByTestId('add-to-cart'));
  await waitFor(() => expect(onAdded).toHaveBeenCalledTimes(1));
  expect(readCart()).toEqual([expect.objectContaining({ id: 9, color: 'Red', quantity: 1 })]);
});

test('words: the missing choices and the WhatsApp order', () => {
  expect(missingLabel(['size'])).toBe('Choose size');
  expect(missingLabel(['color'])).toBe('Choose color');
  expect(missingLabel(['size', 'color'])).toBe('Choose options');
  expect(whatsappMessage('Pencil', 'HB, pack of 10', 230)).toBe("Hi, I'm interested in: Pencil (HB, pack of 10) (₨230)");
  expect(whatsappMessage('Pencil', '', undefined)).toBe("Hi, I'm interested in: Pencil");
});

test('Share sends the product’s page on the website’s address, not the API’s', async () => {
  mockSlug = 'cafe-creme-pencil';
  serveApi({ '/api/products/by-slug/cafe-creme-pencil': pencil, '/api/products/9/related': { data: [] }, '/api/settings': {} });
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
  try {
    await renderWithProviders(<ProductScreen />);
    await userEvent.press(await screen.findByRole('button', { name: 'Share' }));
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://www.example.com/products/cafe-creme-pencil' }));
  } finally {
    share.mockRestore();
  }
});

test('related products that can’t be reached: none shown, and the failure reaches the query cache', async () => {
  mockSlug = 'cafe-creme-pencil';
  serveApi({ '/api/products/by-slug/cafe-creme-pencil': pencil, '/api/products/9/related': networkDown, '/api/settings': {} });
  const { client } = await renderWithProviders(<ProductScreen />);
  expect(await screen.findByText('No related products found.')).toBeOnTheScreen();
  // An error, not an empty list: the query cache sees it (src/offline/reachability.ts).
  expect(client.getQueryState(['related', 9])).toMatchObject({ status: 'error', error: expect.any(NetworkError) });
});

// TEST_PLAN "Screen states" and "Product not found" (a deleted product too).
describe('the product screen while loading, failing and offline', () => {
  const said = watchAnnouncements();
  const BY_SLUG = '/api/products/by-slug/red-notebook';
  const asked = (urls: URL[]) => urls.filter((url) => url.pathname === BY_SLUG).length;
  /** A client that has the notebook saved, as the app's persisted cache restores it. */
  const savedNotebook = () => {
    const client = testQueryClient();
    client.setQueryData(queryKeys.product('red-notebook'), notebook);
    return client;
  };

  beforeEach(() => {
    mockSlug = 'red-notebook';
  });

  test('the skeleton while the product is on its way, then the product', async () => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    serveApi({
      [BY_SLUG]: async () => {
        await held;
        return notebook;
      },
    });
    try {
      await renderWithProviders(<ProductScreen />);
      expect(screen.getByTestId('product-loading')).toBeOnTheScreen();
      await act(async () => answer());
      expect(await screen.findAllByRole('header', { name: 'Red Notebook' })).toHaveLength(2);
      expect(screen.queryByTestId('product-loading')).toBeNull();
    } finally {
      answer();
    }
  });

  test("a 500 gives the website's message with Try again (no gallery), which shows the product", async () => {
    let calls = 0;
    serveApi({ [BY_SLUG]: () => (calls++ === 0 ? reply(500, { error: 'Internal Server Error' }) : notebook) });
    await renderWithProviders(<ProductScreen />);
    expect(await screen.findByText('Something went wrong on our end while trying to load this product. Please try again in a moment.')).toBeOnTheScreen();
    await settleAnnouncements();
    expect(said()).toEqual(['Something went wrong on our end while trying to load this product. Please try again in a moment.']);
    expect(screen.queryByTestId('product-gallery')).toBeNull();
    expect(screen.queryByTestId('gallery-none')).toBeNull();
    await userEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findAllByRole('header', { name: 'Red Notebook' })).toHaveLength(2);
  });

  test('offline with nothing saved: the offline words, and no request', async () => {
    const urls = serveApi({ [BY_SLUG]: notebook });
    await act(async () => onlineManager.setOnline(false));
    await renderWithProviders(<ProductScreen />);
    expect(await screen.findByText(OFFLINE_NOTHING)).toBeOnTheScreen();
    expect(asked(urls)).toBe(0);
  });

  test('offline with the product saved: it shows, and Add to cart works', async () => {
    const urls = serveApi({ [BY_SLUG]: notebook, '/api/products/2/related': { data: [pencil] } });
    await act(async () => onlineManager.setOnline(false));
    await renderWithProviders(<ProductScreen />, savedNotebook());
    expect(screen.getAllByRole('header', { name: 'Red Notebook' })).toHaveLength(2);
    await userEvent.press(screen.getByTestId('add-to-cart'));
    expect(readCart()).toEqual([expect.objectContaining({ id: notebook.id, quantity: 1 })]);
    expect(asked(urls)).toBe(0);
    // Its related list isn't saved (kept 3 days, the product 7): no section, no cards waiting.
    expect(screen.queryByText('Related products')).toBeNull();
    expect(screen.queryByText('No related products found.')).toBeNull();
    // Back online, the related products come.
    await act(async () => onlineManager.setOnline(true));
    expect(await screen.findByTestId('related-products')).toBeOnTheScreen();
    expect(within(screen.getByTestId('related-products')).getByText(pencil.name)).toBeOnTheScreen();
  });

  test('online, the related products on their way: the section with skeleton cards, then the cards', async () => {
    let answer!: () => void;
    const held = new Promise<void>((resolve) => (answer = resolve));
    serveApi({
      [BY_SLUG]: notebook,
      '/api/products/2/related': async () => {
        await held;
        return { data: [pencil] };
      },
    });
    await renderWithProviders(<ProductScreen />, savedNotebook());
    expect(await screen.findByText('Related products')).toBeOnTheScreen();
    expect(screen.queryByTestId('related-products')).toBeNull();
    await act(async () => answer());
    expect(within(await screen.findByTestId('related-products')).getByText(pencil.name)).toBeOnTheScreen();
  });

  test('offline with the product and its related list saved: both show', async () => {
    serveApi({ [BY_SLUG]: notebook });
    await act(async () => onlineManager.setOnline(false));
    const client = savedNotebook();
    client.setQueryData(queryKeys.related(notebook.id), [pencil]);
    await renderWithProviders(<ProductScreen />, client);
    expect(within(screen.getByTestId('related-products')).getByText(pencil.name)).toBeOnTheScreen();
  });

  test('a saved product deleted since: its refresh answers 404, so Product not found (no gallery, no name)', async () => {
    serveApi({ [BY_SLUG]: reply(404, { error: 'Product not found' }) });
    await renderWithProviders(<ProductScreen />, savedNotebook());
    expect(await screen.findByText('Product not found')).toBeOnTheScreen();
    expect(screen.getByText('This product is no longer available.')).toBeOnTheScreen();
    expect(screen.queryByTestId('product-gallery')).toBeNull();
    expect(screen.queryByTestId('add-to-cart')).toBeNull();
    // The header doesn't name the product that is gone.
    expect(screen.queryByRole('header', { name: 'Red Notebook' })).toBeNull();
  });

  test('gone stays gone: a later refresh that fails keeps Product not found; the product back brings it back', async () => {
    const answers = [reply(404, { error: 'Product not found' }), reply(500, { error: 'Internal Server Error' }), notebook];
    serveApi({ [BY_SLUG]: () => answers.shift() });
    const client = savedNotebook();
    await renderWithProviders(<ProductScreen />, client);
    expect(await screen.findByText('Product not found')).toBeOnTheScreen();
    await act(async () => client.refetchQueries({ queryKey: queryKeys.product('red-notebook') }));
    await waitFor(() => expect(client.getQueryState(queryKeys.product('red-notebook'))?.error).toMatchObject({ status: 500 }));
    expect(screen.getByText('Product not found')).toBeOnTheScreen();
    expect(screen.queryByTestId('add-to-cart')).toBeNull();
    await act(async () => client.refetchQueries({ queryKey: queryKeys.product('red-notebook') }));
    expect(await screen.findByTestId('add-to-cart')).toBeOnTheScreen();
    expect(screen.queryByText('Product not found')).toBeNull();
  });
});

describe('what VoiceOver and TalkBack are told', () => {
  const said = watchAnnouncements();

  test('the quantity after its own press, a refusal on each press, then added', async () => {
    mockSlug = 'red-notebook';
    serveApi({ '/api/products/by-slug/red-notebook': { ...notebook, stock: 2 }, '/api/products/2/related': { data: [] }, '/api/settings': {} });
    await renderWithProviders(<ProductScreen />);
    await screen.findByTestId('add-to-cart');
    await settleAnnouncements();
    expect(said()).toEqual([]);
    await userEvent.press(screen.getByRole('button', { name: 'One more' }));
    await settleAnnouncements();
    await userEvent.press(screen.getByRole('button', { name: 'One more' }));
    await settleAnnouncements();
    await userEvent.press(screen.getByRole('button', { name: 'One more' }));
    await settleAnnouncements();
    expect(screen.getByRole('alert', { name: 'Only 2 pieces are available.' })).toBeOnTheScreen();
    await userEvent.press(screen.getByTestId('add-to-cart'));
    await settleAnnouncements();
    expect(said()).toEqual(['Quantity 2 pieces', 'Only 2 pieces are available.', 'Only 2 pieces are available.', 'Red Notebook added to your cart']);
  });

  test('from the options sheet, added is left to the card (said once there, not here)', async () => {
    serveApi({ '/api/products/9': { ...pencil, colors: pencil.colors!.slice(0, 2) } });
    const onAdded = jest.fn();
    await renderWithProviders(
      <OptionsSheetProvider>
        <OpenButton onAdded={onAdded} />
      </OptionsSheetProvider>,
    );
    await userEvent.press(screen.getByRole('button', { name: 'Open options' }));
    await userEvent.press(await screen.findByRole('button', { name: 'Red' }));
    await userEvent.press(screen.getByTestId('add-to-cart'));
    await waitFor(() => expect(onAdded).toHaveBeenCalledTimes(1));
    await settleAnnouncements();
    expect(said()).toEqual([]);
  });

  test('the options sheet that can’t load: its message (in a Text: it crashed before) is said, without Try again', async () => {
    // A card's product listed without its sizes: the sheet needs them from the server.
    const listed = { ...markerSet, sizes: undefined };
    serveApi({ [`/api/products/${markerSet.id}`]: reply(500, { error: 'Internal Server Error' }) });
    function OpenListed() {
      const open = useOpenOptions();
      return (
        <Pressable accessibilityRole="button" style={{ minHeight: 48 }} onPress={() => open({ product: listed, onAdded: jest.fn() })}>
          <Text>Open options</Text>
        </Pressable>
      );
    }
    await renderWithProviders(
      <OptionsSheetProvider>
        <OpenListed />
      </OptionsSheetProvider>,
    );
    await userEvent.press(screen.getByRole('button', { name: 'Open options' }));
    await screen.findByRole('button', { name: 'Try again' }, { timeout: 15000 });
    await settleAnnouncements();
    expect(said()).toEqual(['Something went wrong on our end while trying to load the options of this product. Please try again in a moment.']);
  });

  test.each(['ios', 'android'] as const)('on %s, the gallery’s counters as the pictures change', async (os) => {
    jest.replaceProperty(Platform, 'OS', os);
    await renderGallery();
    await settleAnnouncements();
    await showPicture(1);
    await settleAnnouncements();
    await userEvent.press(screen.getByRole('imagebutton', { name: 'Pencil, image 2 of 5' }));
    await settleAnnouncements();
    await userEvent.press(screen.getByRole('button', { name: 'Next image' }));
    await settleAnnouncements();
    // Android: the counters' own live regions say them; iOS: the app does.
    expect(said()).toEqual(os === 'ios' ? ['Image 2 / 5', 'Image 3 / 5'] : []);
    expect(screen.getByLabelText('Image 3 / 5').props.accessibilityLiveRegion).toBe('polite');
    expect(screen.getByLabelText('Image 2 / 5').props.accessibilityLiveRegion).toBe('polite');
  });
});
