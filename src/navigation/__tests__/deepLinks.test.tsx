// Links that open the app at a screen (TEST_PLAN "Deep links"; SCREENS_AND_FLOWS "Deep links"): the real
// routes, tab stacks (with their anchors, so Back has somewhere to go) and `+native-intent`, which every
// incoming URL passes first. The root is a plain stack: the app's own root also loads fonts, Sentry, push
// and the persisted cache, which these links don't depend on.
//
// renderRouter turns on Jest's fake timers for this file, so every wait goes through findBy or waitFor
// (they move the fake clock on); no answer is held.
import { QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import { getGuestToken, __resetSessionForTests } from '@/auth/session';
import { notebook } from '@/test/fixtures';
import { page, serveApi, servedRequests, testQueryClient } from '@/test/render';

import * as NativeIntent from '../../../app/+native-intent';
import ProductScreen from '../../../app/products/[slug]';
import AccountScreen from '../../../app/(tabs)/(account)/account/index';
import * as AccountStack from '../../../app/(tabs)/(account)/_layout';
import CartScreen from '../../../app/(tabs)/(cart)/cart';
import ConfirmationRoute from '../../../app/(tabs)/(cart)/order-confirmation/[orderId]';
import * as CartStack from '../../../app/(tabs)/(cart)/_layout';
import CategoryScreen from '../../../app/(tabs)/(categories)/categories/[slug]';
import CategoriesScreen from '../../../app/(tabs)/(categories)/categories/index';
import * as CategoriesStack from '../../../app/(tabs)/(categories)/_layout';
import BrandScreen from '../../../app/(tabs)/(home)/brands/[slug]';
import HomeScreen from '../../../app/(tabs)/(home)/index';
import * as HomeStack from '../../../app/(tabs)/(home)/_layout';
import ProductsScreen from '../../../app/(tabs)/(search)/products/index';
import SearchScreen from '../../../app/(tabs)/(search)/search';
import * as SearchStack from '../../../app/(tabs)/(search)/_layout';
import TabsLayout from '../../../app/(tabs)/_layout';

function TestRoot() {
  return <Stack screenOptions={{ headerShown: false }} />;
}

const routes = {
  _layout: TestRoot,
  // The whole module: renderRouter sends the first URL through redirectSystemPath only with it.
  '+native-intent': NativeIntent,
  'products/[slug]': ProductScreen,
  '(tabs)/_layout': TabsLayout,
  // Whole modules too: each stack's anchor (unstable_settings) goes under a linked screen.
  '(tabs)/(home)/_layout': HomeStack,
  '(tabs)/(home)/index': HomeScreen,
  '(tabs)/(home)/brands/[slug]': BrandScreen,
  '(tabs)/(categories)/_layout': CategoriesStack,
  '(tabs)/(categories)/categories/index': CategoriesScreen,
  '(tabs)/(categories)/categories/[slug]': CategoryScreen,
  '(tabs)/(search)/_layout': SearchStack,
  '(tabs)/(search)/search': SearchScreen,
  '(tabs)/(search)/products/index': ProductsScreen,
  '(tabs)/(cart)/_layout': CartStack,
  '(tabs)/(cart)/cart': CartScreen,
  '(tabs)/(cart)/order-confirmation/[orderId]': ConfirmationRoute,
  '(tabs)/(account)/_layout': AccountStack,
  '(tabs)/(account)/account/index': AccountScreen,
};

const TOKEN = 'g'.repeat(43);
const stationery = { id: 1, name: 'Stationery', description: 'Pens, notebooks and more' };
const dollar = {
  id: 4,
  name: 'Dollar',
  slug: 'dollar',
  description: null,
  productCount: 12,
  active: true,
  categories: [{ name: 'Stationery', productCount: 12 }],
};
const guestOrder = {
  id: '128',
  userId: null,
  items: [{ id: 7, name: 'Red Notebook', price: 120, image: null, quantity: 1 }],
  shippingAddress: { name: 'Sara Ahmed', email: null, phone: '03001234567', address: 'House 12, Street 4, Farid Town, Sahiwal', city: null, zipCode: null },
  paymentMethod: 'cod',
  deliverySlot: 'Normal delivery (within 7 days)',
  subtotal: '120.0',
  deliveryCharges: '61.5',
  roundingAdjustment: 0.5,
  total: 182,
  status: 'pending',
  guest: true,
  createdAt: '2026-11-23T10:00:00Z',
};

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={testQueryClient()}>{children}</QueryClientProvider>;
const asked = (path: string) => servedRequests().filter((entry) => entry.url.pathname === path);

beforeEach(() => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  __resetSessionForTests();
  serveApi({
    '/api/products/by-slug/red-notebook': notebook,
    '/api/products': page([notebook]),
    '/api/categories': [stationery],
    '/api/brands/dollar': dollar,
    '/api/brands': [dollar],
    'POST /api/orders/128/guest': guestOrder,
    '/api/settings': { whatsappConfirmation: false },
  });
});
afterEach(() => act(async () => onlineManager.setOnline(true)));

test('/products/<slug>: the product over the tabs, asked for by its slug; Back goes Home', async () => {
  await renderRouter(routes, { initialUrl: '/products/red-notebook', wrapper });
  expect(await screen.findByTestId('screen-product')).toBeOnTheScreen();
  expect(screen).toHavePathname('/products/red-notebook');
  expect((await screen.findAllByRole('header', { name: 'Red Notebook' })).length).toBeGreaterThan(0);
  expect(asked('/api/products/by-slug/red-notebook')).toHaveLength(1);
  expect(screen.queryAllByRole('tab')).toHaveLength(0);
  expect(screen).toHaveSearchParams({ slug: 'red-notebook' });
  // Nothing under it: Back replaces it with Home.
  expect(router.canGoBack()).toBe(false);
  await fireEvent.press(screen.getByTestId('header-back'));
  await waitFor(() => expect(screen).toHavePathname('/'));
  expect(await screen.findByRole('tab', { name: 'Home', selected: true })).toBeOnTheScreen();
});

test('/categories/<slug>?brand=: the category in the Categories tab, every list request with its category and brand; Back goes to Categories', async () => {
  await renderRouter(routes, { initialUrl: '/categories/stationery?brand=dollar', wrapper });
  expect(await screen.findByText('Pens, notebooks and more')).toBeOnTheScreen();
  expect(screen).toHavePathname('/categories/stationery');
  // The route's own param and the link's brand, nothing else.
  expect(screen).toHaveSearchParams({ slug: 'stationery', brand: 'dollar' });
  expect(screen.getByRole('tab', { name: 'Categories', selected: true })).toBeOnTheScreen();
  expect(await screen.findByRole('button', { name: 'Remove filter Brand: Dollar' })).toBeOnTheScreen();
  expect(await screen.findByText('Showing 1 product')).toBeOnTheScreen();
  const lists = asked('/api/products');
  expect(lists.length).toBeGreaterThan(0);
  for (const entry of lists) {
    expect(entry.url.searchParams.get('category')).toBe('Stationery');
    expect(entry.url.searchParams.get('brand')).toBe('dollar');
  }
  // The tab's first screen is under it (the stack's anchor).
  expect(router.canGoBack()).toBe(true);
  await fireEvent.press(screen.getByTestId('header-back'));
  await waitFor(() => expect(screen).toHavePathname('/categories'));
  expect(screen.getByRole('tab', { name: 'Categories', selected: true })).toBeOnTheScreen();
});

test('/brands/<slug>: the brand in the Home tab, asked for by its slug; Back goes Home', async () => {
  await renderRouter(routes, { initialUrl: '/brands/dollar', wrapper });
  expect(await screen.findByRole('header', { name: 'Dollar by category' })).toBeOnTheScreen();
  expect(screen).toHavePathname('/brands/dollar');
  expect(asked('/api/brands/dollar')).toHaveLength(1);
  expect(screen).toHaveSearchParams({ slug: 'dollar' });
  expect(screen.getByRole('tab', { name: 'Home', selected: true })).toBeOnTheScreen();
  // Home is under it (the stack's anchor), so Back goes back, not to a fresh Home.
  expect(router.canGoBack()).toBe(true);
  await fireEvent.press(screen.getByTestId('header-back'));
  await waitFor(() => expect(screen).toHavePathname('/'));
  expect(screen.getByRole('tab', { name: 'Home', selected: true })).toBeOnTheScreen();
});

test('/order-confirmation/<id>#t=<token>: the token kept on the phone, never in the route; the order in the Cart tab; back goes to the cart', async () => {
  await renderRouter(routes, { initialUrl: `/order-confirmation/128#t=${TOKEN}`, wrapper });
  expect(await screen.findByText('Order confirmed!')).toBeOnTheScreen();
  // The route has neither the fragment nor a `t`.
  expect(screen).toHavePathname('/order-confirmation/128');
  expect(screen).toHaveSearchParams({ orderId: '128' });
  expect(await getGuestToken('128')).toBe(TOKEN);
  const posts = asked('/api/orders/128/guest');
  expect(posts).toHaveLength(1);
  expect(posts[0].method).toBe('POST');
  expect(posts[0].body).toEqual({ token: TOKEN });
  expect(posts[0].url.search).toBe('');
  expect(screen.getByRole('tab', { name: 'Cart', selected: true })).toBeOnTheScreen();
  // The screen has no Back of its own (design 21); the system's back goes to the cart under it.
  expect(router.canGoBack()).toBe(true);
  await act(async () => router.back());
  await waitFor(() => expect(screen).toHavePathname('/cart'));
  expect(screen.getByRole('tab', { name: 'Cart', selected: true })).toBeOnTheScreen();
});
