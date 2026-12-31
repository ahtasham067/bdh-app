import { QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import { addToCart } from '@/cart/cart';
import { appStore } from '@/storage/kv';
import { serveApi, servedRequests, testQueryClient } from '@/test/render';

import AccountScreen from '../../../app/(tabs)/(account)/account/index';
import * as AccountStack from '../../../app/(tabs)/(account)/_layout';
import LoginRoute from '../../../app/(tabs)/(account)/login';
import ResetPasswordRoute from '../../../app/(tabs)/(account)/reset-password';
import CartScreen from '../../../app/(tabs)/(cart)/cart';
import CartStack from '../../../app/(tabs)/(cart)/_layout';
import CategoriesScreen from '../../../app/(tabs)/(categories)/categories/index';
import CategoriesStack from '../../../app/(tabs)/(categories)/_layout';
import HomeScreen from '../../../app/(tabs)/(home)/index';
import HomeStack from '../../../app/(tabs)/(home)/_layout';
import SearchScreen from '../../../app/(tabs)/(search)/search';
import SearchStack from '../../../app/(tabs)/(search)/_layout';
import TabsLayout from '../../../app/(tabs)/_layout';
import { OFFLINE_MESSAGE } from '../OfflineBanner';

const routes = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/(home)/_layout': HomeStack,
  '(tabs)/(home)/index': HomeScreen,
  '(tabs)/(categories)/_layout': CategoriesStack,
  '(tabs)/(categories)/categories/index': CategoriesScreen,
  '(tabs)/(search)/_layout': SearchStack,
  '(tabs)/(search)/search': SearchScreen,
  '(tabs)/(cart)/_layout': CartStack,
  '(tabs)/(cart)/cart': CartScreen,
  // The whole module: its anchor (unstable_settings) makes Account the tab's first screen.
  '(tabs)/(account)/_layout': AccountStack,
  '(tabs)/(account)/account/index': AccountScreen,
  '(tabs)/(account)/login': LoginRoute,
  '(tabs)/(account)/reset-password': ResetPasswordRoute,
};

// Home loads the catalog: an empty one here.
beforeEach(() => {
  serveApi({ '/api/products': { products: [], pagination: { currentPage: 1, totalPages: 1 } }, '/api/categories': [], '/api/brands': [] });
});

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={testQueryClient()}>{children}</QueryClientProvider>;

afterEach(async () => {
  await act(async () => onlineManager.setOnline(true));
});

test('Home opens first, with the logo header and five tabs in the design order', async () => {
  await renderRouter(routes, { initialUrl: '/', wrapper });
  expect(screen).toHavePathname('/');
  expect(screen.getByLabelText('Bharawan Di Hatti, Kids, Toys & Stationery')).toBeOnTheScreen();
  expect(screen.getAllByRole('tab').map((tab) => tab.props.accessibilityLabel)).toEqual(['Home', 'Categories', 'Search', 'Cart', 'Account']);
  expect(screen.getByRole('button', { name: 'Wishlist' })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Home', selected: true })).toBeOnTheScreen();
});

test.each([
  ['Categories', '/categories', 'Categories'],
  ['Search', '/search', 'Search'],
  ['Cart', '/cart', 'Your cart'],
  ['Account', '/account', 'Account'],
])('the %s tab opens %s with its title', async (tab, path, title) => {
  await renderRouter(routes, { initialUrl: '/', wrapper });
  await fireEvent.press(screen.getByRole('tab', { name: tab }));
  expect(screen).toHavePathname(path);
  expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: tab, selected: true })).toBeOnTheScreen();
});

// `npm run phone` prints every console.error of the app in its terminal: opening the tabs must log none.
test('opening the five tabs with the shop’s data logs no error', async () => {
  const errors = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  serveApi({
    '/api/products': {
      products: [
        { id: 3, name: 'Ball Pen (Blue)', slug: 'ball-pen-blue', category: 'Stationery', price: 20, inStock: true },
        { id: 4, name: 'Gel Pen Set', slug: 'gel-pen-set', category: 'Stationery', price: 150, inStock: false },
      ],
      pagination: { currentPage: 1, totalPages: 1 },
    },
    // Two categories can share an id (an imported one answers its legacy id).
    '/api/categories': [
      { id: 5, name: 'Art Supplies' },
      { id: 5, name: 'Craft Paper' },
      { id: 1, name: 'Stationery' },
    ],
    '/api/brands': [{ id: 4, name: 'Dollar', slug: 'dollar', productCount: 12, active: true }],
  });
  await renderRouter(routes, { initialUrl: '/', wrapper });
  for (const tab of ['Categories', 'Search', 'Cart', 'Account', 'Home']) {
    await fireEvent.press(screen.getByRole('tab', { name: tab }));
    expect(screen.getByRole('tab', { name: tab, selected: true })).toBeOnTheScreen();
    // The Search tab's list of categories is there once they have loaded.
    if (tab === 'Search') expect(await screen.findAllByRole('radio')).toHaveLength(5);
  }
  expect(errors.mock.calls.map(([message, ...values]) => [message, values])).toEqual([]);
  errors.mockRestore();
});

test('offline, every screen shows the banner under its header', async () => {
  await renderRouter(routes, { initialUrl: '/', wrapper });
  expect(screen.queryByText(OFFLINE_MESSAGE)).toBeNull();
  await act(async () => onlineManager.setOnline(false));
  expect(screen.getByRole('alert')).toHaveTextContent(OFFLINE_MESSAGE);
  await act(async () => onlineManager.setOnline(true));
  expect(screen.queryByText(OFFLINE_MESSAGE)).toBeNull();
});

test('the reset email’s link opens Reset password inside the Account tab, with its token', async () => {
  await renderRouter(routes, { initialUrl: '/reset-password?token=tok-1', wrapper });
  expect(screen).toHavePathname('/reset-password');
  expect(screen).toHaveSearchParams({ token: 'tok-1' });
  expect(screen.getByRole('header', { name: 'Reset password' })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Account', selected: true })).toBeOnTheScreen();
});

test('Log in sits in the Account tab, with Back to the account', async () => {
  await renderRouter(routes, { initialUrl: '/account', wrapper });
  await fireEvent.press(screen.getByRole('button', { name: 'Log in' }));
  expect(screen).toHavePathname('/login');
  expect(screen.getByRole('header', { name: 'Log in to your account' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(screen).toHavePathname('/account');
});

test('the day-off dialog belongs to Home: not over the cart when the day off starts there, then on Home', async () => {
  appStore.remove('closureNoticeSeen');
  addToCart({ id: 4, product_id: 4, name: 'Geometry Box', price: '100' }, 1);
  let open = true;
  serveApi({
    '/api/products': { products: [], pagination: { currentPage: 1, totalPages: 1 } },
    '/api/categories': [],
    '/api/brands': [],
    '/api/ordering': () => ({
      open,
      message: null,
      today: '2026-12-14',
      todayLabel: 'Today',
      nextOpenDate: '2026-12-15',
      nextOpenLabel: 'tomorrow',
      options: [],
    }),
    'POST /api/cart/quote': {
      ok: true,
      lines: [
        {
          productId: 4,
          title: 'Geometry Box',
          name: 'Geometry Box',
          purchase: 'single',
          unitPrice: 100,
          originalPrice: 100,
          quantity: 1,
          available: null,
          problems: [],
          priceChanged: false,
        },
      ],
      subtotal: 100,
      deliveryCharges: null,
      roundingAdjustment: null,
      total: null,
      deliveryType: 'delivery',
      delivery: { status: 'needs_city', city: null, free: false, message: 'Please choose your city from the list, so we can work out the delivery charge.' },
      freeDeliveryThreshold: 0,
      minimumOrderAmount: 0,
    },
  });
  await renderRouter(routes, { initialUrl: '/', wrapper });
  await waitFor(() => expect(servedRequests().some((request) => request.url.pathname === '/api/ordering')).toBe(true));
  open = false;
  await fireEvent.press(screen.getByRole('tab', { name: /^Cart/ }));
  expect(screen).toHavePathname('/cart');
  // The cart asks again and says it in its own notice; Home, mounted under it, keeps its dialog closed
  // (hidden elements included: a native Modal shows even from a screen that is not in view).
  expect(await screen.findByText('The shop is closed today')).toBeOnTheScreen();
  expect(screen.queryByTestId('closure-dialog', { includeHiddenElements: true })).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: 'Home' }));
  expect(await screen.findByTestId('closure-dialog')).toBeOnTheScreen();
  expect(screen.getByText('The shop is closed today.')).toBeOnTheScreen();
  appStore.remove('cart');
});

// The Cart tab's count (SCREENS_AND_FLOWS "Tabs"; kit.css .badge-count): the units in the cart, "99+"
// past 99 on the badge, and the real count in the tab's label ("Cart, 120 items").
describe('the Cart tab’s count', () => {
  const line = (id: number) => ({ id, product_id: id, name: `Item ${id}`, price: '100' });
  /** The figures on the Cart tab's badge, or null without one. */
  const badge = (tab: ReturnType<typeof screen.getByRole>) => within(tab).queryByText(/^(\d+|99\+)$/)?.props.children ?? null;

  beforeEach(() => appStore.remove('cart'));
  afterEach(() => appStore.remove('cart'));

  test('an empty cart: the tab reads "Cart", with no badge', async () => {
    await renderRouter(routes, { initialUrl: '/', wrapper });
    expect(badge(screen.getByRole('tab', { name: 'Cart' }))).toBeNull();
  });

  test('one unit: "Cart, 1 item" and 1', async () => {
    addToCart(line(4), 1);
    await renderRouter(routes, { initialUrl: '/', wrapper });
    expect(String(badge(screen.getByRole('tab', { name: 'Cart, 1 item' })))).toBe('1');
  });

  test('three lines of 5 units: units, not lines ("Cart, 5 items" and 5)', async () => {
    addToCart(line(4), 1);
    addToCart(line(7), 2);
    addToCart(line(9), 2);
    await renderRouter(routes, { initialUrl: '/', wrapper });
    expect(String(badge(screen.getByRole('tab', { name: 'Cart, 5 items' })))).toBe('5');
  });

  test('past 99: "99+" on the badge, the real count in the label', async () => {
    addToCart(line(4), 40);
    addToCart(line(7), 40);
    addToCart(line(9), 40);
    await renderRouter(routes, { initialUrl: '/', wrapper });
    expect(badge(screen.getByRole('tab', { name: 'Cart, 120 items' }))).toBe('99+');
  });

  test('it follows the cart while the tabs show', async () => {
    await renderRouter(routes, { initialUrl: '/', wrapper });
    expect(badge(screen.getByRole('tab', { name: 'Cart' }))).toBeNull();
    await act(async () => addToCart(line(4), 2));
    expect(String(badge(screen.getByRole('tab', { name: 'Cart, 2 items' })))).toBe('2');
    await act(async () => appStore.remove('cart'));
  });
});
