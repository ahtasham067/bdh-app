import { onlineManager } from '@tanstack/react-query';
import { act, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';

import { queryKeys } from '@/api/queries';

import { BrandStrip, phoneStrip } from '@/components/home/BrandStrip';
import { CategoryTiles } from '@/components/home/CategoryTiles';
import { ClosureDialog } from '@/components/home/ClosureDialog';
import { EraserIcon, PaletteIcon, PenIcon } from '@/components/ink/icons';
import { showcaseOf } from '@/components/home/HeroBanner';
import { trustItems } from '@/components/home/TrustRow';
import { NOT_SAVED } from '@/components/ui/States';
import type { BrandSummary } from '@/lib/brands';
import { categoryPath } from '@/lib/categories';
import { DEFAULT_STORE_HOURS, hoursNote } from '@/lib/store-hours';
import { outletAddress, STORE_CONTACT, STORE_OUTLETS } from '@/lib/store-contact';
import { HELP_PAGES } from '@/navigation/links';
import { appStore } from '@/storage/kv';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';
import { geometryBox, notebook, pencil } from '@/test/fixtures';
import { page, renderWithProviders, reply, serveApi, testQueryClient } from '@/test/render';
import { colors } from '@/theme/tokens';

import HomeScreen from '../../../../app/(tabs)/(home)/index';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), canGoBack: () => false, replace: jest.fn() }, useIsFocused: () => true }));
const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };

const brands = (count: number): BrandSummary[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `Brand ${i + 1}`,
    slug: `brand-${i + 1}`,
    description: null,
    productCount: 100 - i,
    active: true,
  }));

beforeEach(() => {
  router.push.mockReset();
  appStore.remove('closureNoticeSeen');
});
// Online again only after jest.setup's accessibility audit, which runs first among the file's hooks, so
// the audit sees an offline test's own screen, not the next state.
afterEach(() => act(async () => onlineManager.setOnline(true)));

test.each([
  [0, 0, null],
  [1, 1, null],
  [3, 3, null],
  [8, 4, '+4 more'],
  [12, 4, '+8 more'],
  [100, 4, '+96 more'],
])('%i brands on a phone: %i chips and %s', (count, chips, more) => {
  const strip = phoneStrip(brands(count));
  expect(strip.chips).toHaveLength(chips);
  expect(strip.more > 0 ? `+${strip.more} more` : null).toBe(more);
});

test('the strip lists brands with products, most first, and "+N more" opens Brands', async () => {
  await renderWithProviders(<BrandStrip brands={[...brands(12), { id: 99, name: 'Empty', slug: 'empty', description: null, productCount: 0 }]} />);
  expect(screen.getByText('Shop by brand')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Brand 1' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Brand 5' })).toBeNull();
  await userEvent.press(screen.getByRole('button', { name: 'View all 8 more brands' }));
  expect(router.push).toHaveBeenCalledWith('/brands');
});

test('no brands with products: no heading, no box', async () => {
  await renderWithProviders(<BrandStrip brands={[{ id: 1, name: 'Empty', slug: 'empty', description: null, productCount: 0 }]} />);
  expect(screen.queryByText('Shop by brand')).toBeNull();
});

test('the collage takes featured products with photos first, then the first page', () => {
  expect(showcaseOf([geometryBox, notebook], [pencil, notebook]).map((product) => product.id)).toEqual([2, 9, 7]);
});

test('the trust row follows the store settings', () => {
  expect(trustItems({ freeDeliveryThreshold: 2000 }).map((item) => item.text)).toEqual([
    'Pay when it arrives',
    'All over Pakistan, within 7 days',
    'On orders of ₨2,000 or more',
    '0324 7888 628',
  ]);
  expect(trustItems({ freeDeliveryThreshold: 0 })[2]).toMatchObject({ title: 'Fair prices' });
});

test('Home shows its sections in the website order', async () => {
  serveApi({
    '/api/categories': [
      { id: 1, name: 'Stationery' },
      { id: 2, name: 'Art Supplies' },
    ],
    '/api/brands': brands(12),
    '/api/products': (url: URL) =>
      url.searchParams.get('featured')
        ? { products: [notebook], pagination: { currentPage: 1, totalPages: 1 } }
        : { products: [geometryBox, pencil], pagination: { currentPage: 1, totalPages: 2, totalCount: 30 } },
    '/api/settings': { freeDeliveryThreshold: 2000, urgentEnabled: true, storeHours: DEFAULT_STORE_HOURS },
    '/api/ordering': { open: true, today: '2026-11-22', message: null, nextOpenLabel: null },
  });
  await renderWithProviders(<HomeScreen />);
  await screen.findByText('Featured products');
  expect(screen.getByText('in Sahiwal')).toBeOnTheScreen();
  const order = ['Shop products', 'Shop by brand', 'Shop by category', 'Cash on delivery', 'Featured products', 'Shop our products', 'Visit or call us'];
  // Every text on the screen, in order: the sections' titles must come in the website's order.
  const texts = screen.getAllByText(/./).map((node) => [node.props.children].flat(Infinity).join(''));
  const positions = order.map((text) => texts.findIndex((value) => value.startsWith(text)));
  expect(positions.every((value, index) => value >= 0 && (index === 0 || value > positions[index - 1]))).toBe(true);
  expect(await screen.findByText('Showing 2 of 30 products')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Show more products' })).toBeOnTheScreen();
  expect(screen.getByText('On orders of ₨2,000 or more')).toBeOnTheScreen();
});

test('Home’s hero, WhatsApp band, hours and footer say what the website’s do', async () => {
  serveApi({
    '/api/categories': [
      { id: 1, name: 'Stationery' },
      { id: 2, name: 'Art Supplies' },
      { id: 3, name: 'Toys' },
      { id: 4, name: 'Office' },
    ],
    '/api/brands': [],
    '/api/products': { products: [geometryBox], pagination: { currentPage: 1, totalPages: 1, totalCount: 1 } },
    '/api/settings': { storeHours: DEFAULT_STORE_HOURS },
    '/api/ordering': { open: true, today: '2026-11-22', message: null, nextOpenLabel: null },
  });
  await renderWithProviders(<HomeScreen />);
  expect(await screen.findByText('Sahiwal, Punjab')).toBeOnTheScreen();
  expect(screen.getByText(/Get it delivered to your door, or send us your list on WhatsApp\./)).toBeOnTheScreen();
  // The phone under the WhatsApp band's button.
  expect(within(screen.getByTestId('whatsapp-band')).getByText(STORE_CONTACT.phoneDisplay)).toBeOnTheScreen();
  expect(await screen.findByText(hoursNote(DEFAULT_STORE_HOURS))).toBeOnTheScreen();

  const footer = within(screen.getByTestId('home-footer'));
  expect(footer.getByText(/^Toys, school, office and art supplies/)).toBeOnTheScreen();
  for (const chip of ['Cash on delivery', 'Home delivery', 'WhatsApp orders']) expect(footer.getByText(chip)).toBeOnTheScreen();
  for (const label of [
    'All products',
    'All categories',
    'Brands',
    ...HELP_PAGES.map((entry) => entry.label),
    'Contact',
    'Chat on WhatsApp',
    'Get directions',
  ]) {
    expect(footer.getByRole('link', { name: label })).toBeOnTheScreen();
  }
  expect(footer.getByRole('link', { name: STORE_CONTACT.email })).toBeOnTheScreen();
  for (const outlet of STORE_OUTLETS) {
    expect(footer.getByText(outletAddress(outlet))).toBeOnTheScreen();
    expect(footer.getByRole('link', { name: `Open in Google Maps: ${outlet.area}` })).toBeOnTheScreen();
  }
  // Up to three live categories, each opening its page.
  expect(await footer.findByRole('link', { name: 'Toys' })).toBeOnTheScreen();
  expect(footer.queryByRole('link', { name: 'Office' })).toBeNull();
  await userEvent.press(footer.getByRole('link', { name: 'Art Supplies' }));
  expect(router.push).toHaveBeenCalledWith(categoryPath('Art Supplies'));
  expect(footer.getByText(/^© \d{4} Bharawan Di Hatti$/)).toBeOnTheScreen();
});

test('the day-off notice shows once per day', async () => {
  serveApi({ '/api/ordering': { open: false, today: '2026-11-22', message: 'Closed for Eid.', nextOpenLabel: 'Tomorrow' } });
  await renderWithProviders(<ClosureDialog />);
  expect(await screen.findByText('The shop is closed today.')).toBeOnTheScreen();
  expect(screen.getByText('Closed for Eid. Orders open again tomorrow. You can still browse the shop.')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'OK' }));
  expect(screen.queryByText('The shop is closed today.')).toBeNull();
  expect(appStore.getString('closureNoticeSeen')).toBe('2026-11-22');
  await act(async () => {});
});

type HostNode = string | { props: Record<string, unknown>; children: HostNode[] };
/** A drawing's paths, which tell one icon from another. */
const shapesOf = (node: HostNode): string[] =>
  typeof node === 'string' ? [] : [...(typeof node.props.d === 'string' ? [node.props.d] : []), ...node.children.flatMap(shapesOf)];

// SCREENS_AND_FLOWS Home "Pictures": each tile shows its kind's drawing (kindFor: by its name, else its place).
test("category tiles: each with its kind's drawing, picked by name or by its place in the list", async () => {
  await renderWithProviders(
    <>
      <CategoryTiles
        categories={[
          { id: 1, name: 'Odds and Ends' },
          { id: 2, name: 'Art Supplies' },
          { id: 3, name: 'Sundries' },
          { id: 4, name: 'Stationery' },
        ]}
        loading={false}
      />
      {/* The drawings themselves, to tell the tiles' apart (the pen and the marker share a tint). */}
      <View testID="drawing-pen">
        <PenIcon />
      </View>
      <View testID="drawing-palette">
        <PaletteIcon />
      </View>
      <View testID="drawing-eraser">
        <EraserIcon />
      </View>
    </>,
  );
  const tint = (name: string) =>
    StyleSheet.flatten(screen.getByTestId(`tile-kind-${name}`, { includeHiddenElements: true }).props.style).backgroundColor as string;
  // The website's cycle by place (0 the pen, 1 paper, 2 an eraser, 3 a file) unless the name says the kind:
  // Art Supplies is art, not paper, and Stationery a pen, not a file. The place counts across the rows.
  expect([tint('Odds and Ends'), tint('Art Supplies'), tint('Sundries'), tint('Stationery')]).toEqual([
    colors.tintBlue,
    colors.tintViolet,
    colors.tintTeal,
    colors.tintBlue,
  ]);
  const shapes = (id: string) => shapesOf(screen.getByTestId(id, { includeHiddenElements: true }));
  expect([shapes('tile-kind-Odds and Ends'), shapes('tile-kind-Art Supplies'), shapes('tile-kind-Sundries'), shapes('tile-kind-Stationery')]).toEqual([
    shapes('drawing-pen'),
    shapes('drawing-palette'),
    shapes('drawing-eraser'),
    shapes('drawing-pen'),
  ]);
  // The drawing isn't read out: the link is the category's name alone.
  expect(screen.getByRole('link', { name: 'Odds and Ends' })).toBeOnTheScreen();
  expect(screen.getByTestId('tile-kind-Sundries', { includeHiddenElements: true }).props.accessibilityElementsHidden).toBe(true);
});

test('category tiles while loading: skeletons for the six a phone shows', async () => {
  await renderWithProviders(<CategoryTiles categories={[]} loading />);
  expect(screen.getAllByTestId('category-tile-skeleton-row', { includeHiddenElements: true })).toHaveLength(3);
});

test('category tiles sharing a legacy id: both shown, no duplicate keys', async () => {
  const error = jest.spyOn(console, 'error');
  await renderWithProviders(
    <CategoryTiles
      categories={[
        { id: 5, name: 'Shadowing Category' },
        { id: 5, name: 'Shadowed Category' },
        { id: 1, name: 'Stationery' },
      ]}
      loading={false}
    />,
  );
  expect(screen.getByRole('link', { name: 'Shadowing Category' })).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: 'Shadowed Category' })).toBeOnTheScreen();
  expect(error.mock.calls.filter((call) => call.some((part) => String(part).includes('same key')))).toEqual([]);
  error.mockRestore();
});

// TEST_PLAN "Screen states" for Home: the website's CategoryTiles keeps its heading and Browse all
// products while loading and when the categories can't be had; one notice when nothing loads.
describe('Home while loading, failing and offline', () => {
  const said = watchAnnouncements();
  const LOAD_CATEGORIES_FAILED = 'Something went wrong on our end while trying to load the categories. Please try again in a moment.';
  const COULDNT_LOAD = "Couldn't load. Pull to refresh.";
  const eight = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, name: `Category ${i + 1}` }));
  const section = () => within(screen.getByTestId('home-categories'));
  const skeletonRows = () => screen.queryAllByTestId('category-tile-skeleton-row', { includeHiddenElements: true });
  const fine = {
    '/api/brands': brands(3),
    '/api/products': (url: URL) =>
      url.searchParams.get('featured') ? { products: [notebook], pagination: { currentPage: 1, totalPages: 1 } } : page([geometryBox, pencil]),
    '/api/settings': { freeDeliveryThreshold: 2000, urgentEnabled: true, storeHours: DEFAULT_STORE_HOURS },
    '/api/ordering': { open: true, today: '2026-11-22', message: null, nextOpenLabel: null },
  };
  const serverError = () => reply(500, { error: 'Internal Server Error' });

  test('nothing loads: one notice and no section error or Try again; the pull asks for everything again', async () => {
    let failing = true;
    const urls = serveApi({
      ...fine,
      '/api/categories': () => (failing ? serverError() : eight),
      '/api/brands': () => (failing ? serverError() : brands(3)),
      '/api/products': (url: URL) => (failing ? serverError() : fine['/api/products'](url)),
    });
    await renderWithProviders(<HomeScreen />);
    expect(await screen.findByText(COULDNT_LOAD)).toBeOnTheScreen();
    // One notice: no section adds its own error box (the message with Try again). It is said.
    expect(screen.getAllByText(COULDNT_LOAD)).toHaveLength(1);
    await settleAnnouncements();
    expect(said()).toEqual([COULDNT_LOAD]);
    expect(screen.queryAllByTestId('load-error')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.queryByText(LOAD_CATEGORIES_FAILED)).toBeNull();
    expect(screen.queryByText(/trying to load the products/)).toBeNull();
    // The section stays, as on the website, with its heading and Browse all products.
    expect(section().getByRole('header', { name: 'Shop by category' })).toBeOnTheScreen();
    expect(section().getByRole('button', { name: 'Browse all products' })).toBeOnTheScreen();
    expect(skeletonRows()).toHaveLength(0);
    const before = urls.length;
    failing = false;
    await act(async () => screen.getByTestId('home-scroll').props.refreshControl.props.onRefresh());
    expect(await within(await screen.findByTestId('home-categories')).findByRole('link', { name: 'Category 1' })).toBeOnTheScreen();
    expect(await screen.findByText('Showing 2 of 2 products')).toBeOnTheScreen();
    expect(screen.queryByText(COULDNT_LOAD)).toBeNull();
    const again = urls.slice(before).map((url) => url.pathname);
    expect(again).toEqual(expect.arrayContaining(['/api/categories', '/api/brands', '/api/products', '/api/settings']));
    expect(again.filter((path) => path === '/api/products')).toHaveLength(2);
  });

  test("nothing loads, then a search in the grid fails: the search's own message with Try again", async () => {
    serveApi({
      ...fine,
      '/api/categories': serverError,
      '/api/brands': serverError,
      '/api/products': serverError,
    });
    await renderWithProviders(<HomeScreen />);
    expect(await screen.findByText(COULDNT_LOAD)).toBeOnTheScreen();
    const grid = within(screen.getByTestId('shop-products'));
    await userEvent.type(grid.getByLabelText('Search products'), 'pen');
    expect(await grid.findByText('Something went wrong on our end while trying to load the products. Please try again in a moment.')).toBeOnTheScreen();
    expect(grid.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  });

  test('offline with saved sections: "Showing what you saw last" and when they were saved', async () => {
    serveApi(fine);
    const client = testQueryClient();
    const hour = 60 * 60 * 1000;
    client.setQueryData(queryKeys.categories(), eight, { updatedAt: Date.now() - 2 * hour });
    client.setQueryData(queryKeys.featured(), [notebook], { updatedAt: Date.now() - 3 * hour });
    await act(async () => onlineManager.setOnline(false));
    await renderWithProviders(<HomeScreen />, client);
    expect(screen.getByText('Showing what you saw last')).toBeOnTheScreen();
    // The newest of what is shown.
    expect(screen.getByText('Saved 2 h ago')).toBeOnTheScreen();
    expect(section().getByRole('link', { name: 'Category 1' })).toBeOnTheScreen();
    expect(screen.queryByText(COULDNT_LOAD)).toBeNull();
  });

  test("the categories alone fail: the website's message with Try again and Browse all, no View all; Try again shows skeletons, then tiles", async () => {
    let calls = 0;
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    serveApi({
      ...fine,
      '/api/categories': async () => {
        if (calls++ === 0) return serverError();
        await held;
        return eight;
      },
    });
    try {
      await renderWithProviders(<HomeScreen />);
      expect(await screen.findByText(LOAD_CATEGORIES_FAILED)).toBeOnTheScreen();
      expect(section().getByRole('header', { name: 'Shop by category' })).toBeOnTheScreen();
      expect(section().getByRole('button', { name: 'Browse all products' })).toBeOnTheScreen();
      expect(section().queryByRole('link', { name: /View all/ })).toBeNull();
      expect(screen.queryByText(COULDNT_LOAD)).toBeNull();
      expect(skeletonRows()).toHaveLength(0);
      await userEvent.press(section().getByRole('button', { name: 'Try again' }));
      await waitFor(() => expect(skeletonRows()).toHaveLength(3));
      expect(screen.queryByText(LOAD_CATEGORIES_FAILED)).toBeNull();
      await act(async () => answer());
      expect(await section().findByRole('link', { name: 'Category 1' })).toBeOnTheScreen();
      expect(section().getByRole('link', { name: 'View all 8 categories' })).toBeOnTheScreen();
      expect(skeletonRows()).toHaveLength(0);
    } finally {
      answer();
    }
  });

  test('offline while the categories are on their way: the skeletons stay until the answer, then the tiles', async () => {
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    serveApi({
      ...fine,
      '/api/categories': async () => {
        await held;
        return eight;
      },
    });
    try {
      await renderWithProviders(<HomeScreen />);
      expect(skeletonRows()).toHaveLength(3);
      await act(async () => onlineManager.setOnline(false));
      expect(skeletonRows()).toHaveLength(3);
      expect(section().queryByText(NOT_SAVED)).toBeNull();
      await act(async () => answer());
      expect(await section().findByRole('link', { name: 'Category 1' })).toBeOnTheScreen();
      expect(skeletonRows()).toHaveLength(0);
    } finally {
      answer();
    }
  });

  test('the categories failed, then the phone went offline: not saved for offline use', async () => {
    serveApi({ ...fine, '/api/categories': serverError });
    await renderWithProviders(<HomeScreen />);
    expect(await screen.findByText(LOAD_CATEGORIES_FAILED)).toBeOnTheScreen();
    await act(async () => onlineManager.setOnline(false));
    expect(section().getByText(NOT_SAVED)).toBeOnTheScreen();
    expect(screen.queryByText(LOAD_CATEGORIES_FAILED)).toBeNull();
    expect(section().getByRole('button', { name: 'Browse all products' })).toBeOnTheScreen();
  });

  test('first launch offline: not saved, in the categories and the grid; no skeletons, no notice, no request', async () => {
    const urls = serveApi({ ...fine, '/api/categories': eight });
    await act(async () => onlineManager.setOnline(false));
    await renderWithProviders(<HomeScreen />);
    expect(section().getByText(NOT_SAVED)).toBeOnTheScreen();
    expect(within(screen.getByTestId('shop-products')).getByText(NOT_SAVED)).toBeOnTheScreen();
    expect(skeletonRows()).toHaveLength(0);
    expect(screen.queryByTestId('products-loading')).toBeNull();
    expect(screen.queryByText(COULDNT_LOAD)).toBeNull();
    expect(screen.queryByText('Showing what you saw last')).toBeNull();
    expect(urls.filter((url) => url.pathname === '/api/categories' || url.pathname === '/api/products')).toHaveLength(0);
  });

  test('saved categories whose refresh fails: the saved tiles stay, with no error', async () => {
    serveApi({ ...fine, '/api/categories': serverError });
    const client = testQueryClient();
    client.setQueryData(queryKeys.categories(), eight);
    await renderWithProviders(<HomeScreen />, client);
    await waitFor(() => expect(client.getQueryState(queryKeys.categories())).toMatchObject({ status: 'error', fetchStatus: 'idle' }));
    expect(section().getByRole('link', { name: 'Category 1' })).toBeOnTheScreen();
    expect(section().getByRole('link', { name: 'View all 8 categories' })).toBeOnTheScreen();
    expect(screen.queryByText(LOAD_CATEGORIES_FAILED)).toBeNull();
    expect(skeletonRows()).toHaveLength(0);
  });
});
