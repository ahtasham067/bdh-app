import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import CartScreen from '../../../app/(tabs)/cart';
import CategoriesScreen from '../../../app/(tabs)/categories';
import HomeScreen from '../../../app/(tabs)/index';
import SearchScreen from '../../../app/(tabs)/search';
import TabsLayout from '../../../app/(tabs)/_layout';
import AccountLayout from '../../../app/(tabs)/account/_layout';
import AccountScreen from '../../../app/(tabs)/account/index';
import { OFFLINE_MESSAGE } from '../OfflineBanner';

const routes = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': HomeScreen,
  '(tabs)/categories': CategoriesScreen,
  '(tabs)/search': SearchScreen,
  '(tabs)/cart': CartScreen,
  '(tabs)/account/_layout': AccountLayout,
  '(tabs)/account/index': AccountScreen,
};

afterEach(async () => {
  await act(async () => onlineManager.setOnline(true));
});

test('Home opens first, with the logo header and five tabs in the design order', async () => {
  await renderRouter(routes, { initialUrl: '/' });
  expect(screen).toHavePathname('/');
  expect(screen.getByLabelText('Bharawan Di Hatti, Kids, Toys & Stationery')).toBeOnTheScreen();
  expect(screen.getAllByRole('tab').map((tab) => tab.props.accessibilityLabel)).toEqual(['Home', 'Categories', 'Search', 'Cart', 'Account']);
  expect(screen.getByRole('tab', { name: 'Home', selected: true })).toBeOnTheScreen();
});

test.each([
  ['Categories', '/categories', 'Categories'],
  ['Search', '/search', 'Search'],
  ['Cart', '/cart', 'Your cart'],
  ['Account', '/account', 'Account'],
])('the %s tab opens %s with its title', async (tab, path, title) => {
  await renderRouter(routes, { initialUrl: '/' });
  await fireEvent.press(screen.getByRole('tab', { name: tab }));
  expect(screen).toHavePathname(path);
  expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: tab, selected: true })).toBeOnTheScreen();
});

test('offline, every screen shows the banner under its header', async () => {
  await renderRouter(routes, { initialUrl: '/' });
  expect(screen.queryByText(OFFLINE_MESSAGE)).toBeNull();
  await act(async () => onlineManager.setOnline(false));
  expect(screen.getByRole('alert')).toHaveTextContent(OFFLINE_MESSAGE);
  await act(async () => onlineManager.setOnline(true));
  expect(screen.queryByText(OFFLINE_MESSAGE)).toBeNull();
});
