import { screen, userEvent } from '@testing-library/react-native';

import { renderWithProviders, serveApi } from '@/test/render';

import CategoriesScreen from '../../../../app/(tabs)/(categories)/categories/index';
import BrandsScreen, { productCountLabel } from '../../../../app/(tabs)/(home)/brands/index';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), canGoBack: () => true, back: jest.fn(), replace: jest.fn() } }));
const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };

const brand = (id: number, productCount = 3) => ({
  id,
  name: `Brand ${String(id).padStart(3, '0')}`,
  slug: `brand-${id}`,
  description: null,
  productCount,
  active: true,
});

beforeEach(() => router.push.mockReset());

test('categories: a tile per category opens its list; Browse all products', async () => {
  serveApi({
    '/api/categories': [
      { id: 1, name: 'Stationery' },
      { id: 2, name: 'Art Supplies' },
    ],
  });
  await renderWithProviders(<CategoriesScreen />);
  await userEvent.press(await screen.findByRole('link', { name: 'Art Supplies' }));
  expect(router.push).toHaveBeenCalledWith('/categories/art-supplies');
  await userEvent.press(screen.getByRole('button', { name: 'Browse all products' }));
  expect(router.push).toHaveBeenCalledWith('/products');
});

// An imported category answers its legacy id, which another category can share (the test stack has two id 5s).
const SHARED_ID = [
  { id: 5, name: 'Shadowing Category' },
  { id: 5, name: 'Shadowed Category' },
];
const duplicateKeyErrors = (spy: jest.SpyInstance) => spy.mock.calls.filter((call: unknown[]) => call.some((part) => String(part).includes('same key')));

test('categories sharing a legacy id: both tiles, no duplicate keys', async () => {
  const error = jest.spyOn(console, 'error');
  serveApi({ '/api/categories': SHARED_ID });
  await renderWithProviders(<CategoriesScreen />);
  expect(await screen.findByRole('link', { name: 'Shadowing Category' })).toBeOnTheScreen();
  expect(screen.getByRole('link', { name: 'Shadowed Category' })).toBeOnTheScreen();
  expect(duplicateKeyErrors(error)).toEqual([]);
  error.mockRestore();
});

test('brands with products, their counts, and "Find a brand" past 12', async () => {
  serveApi({ '/api/brands': [...Array.from({ length: 13 }, (_, i) => brand(i + 1)), brand(99, 0)] });
  await renderWithProviders(<BrandsScreen />);
  expect(await screen.findByText('13 brands')).toBeOnTheScreen();
  expect(screen.queryByText('Brand 099')).toBeNull();
  await userEvent.type(screen.getByLabelText('Find a brand'), '012');
  expect(screen.getByRole('link', { name: 'Brand 012, 3 products' })).toBeOnTheScreen();
  expect(screen.queryByRole('link', { name: 'Brand 001, 3 products' })).toBeNull();
  await userEvent.clear(screen.getByLabelText('Find a brand'));
  await userEvent.type(screen.getByLabelText('Find a brand'), 'zz');
  expect(screen.getByText('No brand matches “zz”.')).toBeOnTheScreen();
});

test('no filter field with 12 or fewer; a tile opens the brand', async () => {
  serveApi({ '/api/brands': [brand(1, 1), brand(2)] });
  await renderWithProviders(<BrandsScreen />);
  await userEvent.press(await screen.findByRole('link', { name: 'Brand 001, 1 product' }));
  expect(router.push).toHaveBeenCalledWith('/brands/brand-1');
  expect(screen.queryByLabelText('Find a brand')).toBeNull();
  expect(productCountLabel(12)).toBe('12 products');
});

test('no brands yet: the empty state with Browse all products', async () => {
  serveApi({ '/api/brands': [] });
  await renderWithProviders(<BrandsScreen />);
  expect(await screen.findByText('No brands yet.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Browse all products' })).toBeOnTheScreen();
});
