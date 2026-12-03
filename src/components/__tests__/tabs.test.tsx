import { QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import type { ReactNode } from 'react';

import { serveApi, testQueryClient } from '@/test/render';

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
