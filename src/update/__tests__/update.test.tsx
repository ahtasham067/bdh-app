import { screen, userEvent } from '@testing-library/react-native';

import { addToCart } from '@/cart/cart';
import { CheckoutScreen, UPDATE_TO_ORDER } from '@/components/checkout/CheckoutScreen';
import { UpdatePrompt } from '@/components/home/UpdatePrompt';
import { appStore } from '@/storage/kv';
import { renderWithProviders, serveApi } from '@/test/render';
import { updateState } from '@/update/appConfig';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock('@/navigation/links', () => ({ ...jest.requireActual('@/navigation/links'), openExternal: jest.fn() }));
const { openExternal } = jest.requireMock('@/navigation/links') as { openExternal: jest.Mock };

const STORE = 'https://play.google.com/store/apps/details?id=pk.bdh.app';
const open = { open: true, message: null, today: '2026-12-03', todayLabel: 'Thu 3 Dec', options: [] };

beforeEach(() => {
  appStore.remove('appUpdateDismissed');
  appStore.remove('cart');
  openExternal.mockClear();
});

test('the versions decide: a newer one offers the update, below the minimum blocks ordering', () => {
  expect(updateState({ latestVersion: '1.2.0', minimumVersion: '1.0.0', storeUrl: STORE }, '1.1.0')).toEqual({
    newer: '1.2.0',
    required: false,
    message: null,
    storeUrl: STORE,
  });
  expect(updateState({ latestVersion: '1.2.0', minimumVersion: '1.2.0', message: ' Security fix. ' }, '1.1.0')).toMatchObject({
    required: true,
    message: 'Security fix.',
  });
  expect(updateState({ latestVersion: '1.1.0' }, '1.1.0')).toMatchObject({ newer: null, required: false });
  expect(updateState(undefined, '1.1.0')).toMatchObject({ newer: null, required: false });
});

test('Update available: once per version; Update opens the store', async () => {
  serveApi({ '/api/app/config': { latestVersion: '99.0.0', storeUrl: STORE }, '/api/ordering': open });
  await renderWithProviders(<UpdatePrompt />);
  expect(await screen.findByText('A newer version of BDH is in the store.')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Not now' }));
  expect(screen.queryByText('Update available')).toBeNull();
  expect(appStore.getString('appUpdateDismissed')).toBe('99.0.0');

  serveApi({ '/api/app/config': { latestVersion: '99.1.0', storeUrl: STORE }, '/api/ordering': open });
  await renderWithProviders(<UpdatePrompt />);
  await userEvent.press(await screen.findByRole('button', { name: 'Update' }));
  expect(openExternal).toHaveBeenCalledWith(STORE);
});

test('below the minimum version, checkout asks to update instead of Place order', async () => {
  addToCart({ id: 7, product_id: 7, name: 'Red Notebook', price: '120' }, 1);
  serveApi({
    '/api/app/config': { minimumVersion: '99.0.0', latestVersion: '99.0.0', storeUrl: STORE },
    '/api/settings': { minimumOrderAmount: 0 },
    '/api/ordering': open,
    '/api/cities': { cities: [{ name: 'Lahore' }] },
    'POST /api/cart/quote': { ok: true, lines: [], subtotal: 120, deliveryCharges: null, total: null, delivery: { status: 'needs_city' } },
  });
  await renderWithProviders(<CheckoutScreen />);
  expect(await screen.findByText(UPDATE_TO_ORDER)).toBeOnTheScreen();
  expect(screen.getByText('You can still browse and see your orders.')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Place order' })).toBeNull();
  expect(screen.queryByTestId('order-agreement')).toBeNull();
  await userEvent.press(screen.getByRole('button', { name: 'Update the app' }));
  expect(openExternal).toHaveBeenCalledWith(STORE);
});
