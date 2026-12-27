import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { saveGuestToken, __resetSessionForTests } from '@/auth/session';
import { NotificationsScreen } from '@/components/account/NotificationsScreen';
import { ConfirmationScreen } from '@/components/checkout/ConfirmationScreen';
import { EXPLAINER_TEXT, NotificationExplainer } from '@/components/push/NotificationExplainer';
import { __resetPushForTests, syncPush } from '@/push/register';
import { explainerState, markExplainerDue, pushEnabled, setPushEnabled, __resetPushSettingsForTests } from '@/push/settings';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';
import { blocked, denied, granted, notifications, PUSH_TOKEN, undetermined } from '@/test/push';
import { appStore } from '@/storage/kv';
import { renderWithProviders, serveApi, servedRequests } from '@/test/render';
import { PUSH_OFFERED_KEY } from '@/update/appConfig';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ orderId: '128' }),
}));

const TOKEN = 'g'.repeat(43);
const ENCODED = '/api/push/devices/ExponentPushToken%5Btest-phone-0001%5D';
const order = {
  id: '128',
  userId: null,
  items: [{ id: 4, name: 'Geometry Box', price: 100, image: null, quantity: 4 }],
  shippingAddress: { name: 'Sara Ahmed', email: null, phone: '03001234567', address: 'House 12, Sahiwal', city: 'Sahiwal', zipCode: null },
  paymentMethod: 'cod',
  deliverySlot: 'Normal delivery (within 7 days)',
  subtotal: '400.0',
  deliveryCharges: '0',
  total: 400,
  status: 'pending',
  guest: true,
  createdAt: '2026-12-12T10:00:00Z',
};
const pushOn = { flags: { push: true } };
const api = (config: unknown = pushOn) => ({
  'POST /api/orders/128/guest': order,
  '/api/settings': { whatsappConfirmation: true },
  '/api/app/config': config,
  'POST /api/push/devices': { registered: true, orders: 1 },
  'DELETE /api/push/devices': {},
});
const registrations = () => servedRequests().filter((entry) => entry.method === 'POST' && entry.url.pathname === '/api/push/devices');

beforeEach(() => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  notifications().__reset();
  __resetSessionForTests();
  __resetPushForTests();
  __resetPushSettingsForTests();
  appStore.remove(PUSH_OFFERED_KEY);
});

describe('the explainer after the first order', () => {
  test('a guest’s first order: “Order updates”, then Turn on asks the system and registers this phone with the order', async () => {
    notifications().__state.permission = undetermined;
    notifications().__state.answer = granted;
    await saveGuestToken('128', TOKEN);
    markExplainerDue();
    serveApi(api());
    await renderWithProviders(<ConfirmationScreen />);
    expect(await screen.findByText(EXPLAINER_TEXT)).toBeOnTheScreen();
    expect(screen.getByText('Order updates')).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('button', { name: 'Turn on' }));
    expect(notifications().requestPermissionsAsync).toHaveBeenCalledWith({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
    expect(registrations()[0].body).toMatchObject({ token: PUSH_TOKEN, guestOrders: [{ orderId: '128', guestToken: TOKEN }] });
    expect(explainerState()).toBe('done');
    expect(screen.queryByText(EXPLAINER_TEXT)).toBeNull();
  });

  test('Not now: nothing asked, and it never comes back on its own', async () => {
    notifications().__state.permission = undetermined;
    markExplainerDue();
    serveApi(api());
    await renderWithProviders(<NotificationExplainer />);
    await userEvent.press(await screen.findByRole('button', { name: 'Not now' }));
    expect(notifications().requestPermissionsAsync).not.toHaveBeenCalled();
    expect(explainerState()).toBe('done');
    expect(screen.queryByText(EXPLAINER_TEXT)).toBeNull();
    markExplainerDue(); // the next order
    expect(explainerState()).toBe('done');
  });

  test('not shown while the server sends no pushes (flags.push false)', async () => {
    notifications().__state.permission = undetermined;
    markExplainerDue();
    serveApi(api({ flags: { push: false } }));
    await renderWithProviders(<NotificationExplainer />);
    await act(async () => undefined);
    expect(screen.queryByText(EXPLAINER_TEXT)).toBeNull();
    expect(explainerState()).toBe('due');
  });

  test('not shown once the system has answered (Android 7 to 12 grant without a prompt)', async () => {
    notifications().__state.permission = granted;
    markExplainerDue();
    serveApi(api());
    await renderWithProviders(<NotificationExplainer />);
    await act(async () => undefined);
    expect(screen.queryByText(EXPLAINER_TEXT)).toBeNull();
  });

  test('not shown before an order is placed', async () => {
    notifications().__state.permission = undetermined;
    serveApi(api());
    await renderWithProviders(<NotificationExplainer />);
    await act(async () => undefined);
    expect(screen.queryByText(EXPLAINER_TEXT)).toBeNull();
  });
});

describe('Account → Notifications', () => {
  const said = watchAnnouncements();
  test('on: the order updates and what they are; off unsubscribes this phone', async () => {
    notifications().__state.permission = granted;
    serveApi(api());
    await syncPush('launch');
    await renderWithProviders(<NotificationsScreen />);
    const toggle = await screen.findByLabelText('Order updates');
    expect(screen.getByText(/Placed, confirmed, shipped \(with the tracking number\), delivered/)).toBeOnTheScreen();
    expect(screen.getByText('Only order updates. No offers or marketing.')).toBeOnTheScreen();
    // The screen's content, not said (docs/plans/announcements.md).
    await settleAnnouncements();
    expect(said()).toEqual([]);
    await act(async () => expect(toggle.props.value).toBe(true));
    await act(async () => fireEvent(toggle, 'valueChange', false));
    expect(pushEnabled()).toBe(false);
    expect(servedRequests().some((entry) => entry.method === 'DELETE' && entry.url.pathname === ENCODED)).toBe(true);
    expect(screen.getByLabelText('Order updates').props.value).toBe(false);
  });

  test('while the server sends no order updates: back to Account, no settings', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { dismissTo: jest.Mock } };
    router.dismissTo.mockClear();
    serveApi(api({ flags: { push: false } }));
    await renderWithProviders(<NotificationsScreen />);
    // Waiting for the first answer ever: the header (with Back), nothing to switch.
    expect(screen.getByTestId('screen-notifications')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Order updates')).toBeNull();
    await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith('/account'));
    expect(screen.queryByLabelText('Order updates')).toBeNull();
  });

  test('opened from an earlier "on" that the server has since turned off: the switch goes', async () => {
    const { router } = jest.requireMock('expo-router') as { router: { dismissTo: jest.Mock } };
    router.dismissTo.mockClear();
    appStore.set(PUSH_OFFERED_KEY, 'on');
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    serveApi(
      api(async () => {
        await held;
        return { flags: { push: false } };
      }),
    );
    await renderWithProviders(<NotificationsScreen />);
    expect(await screen.findByLabelText('Order updates')).toBeOnTheScreen();
    expect(router.dismissTo).not.toHaveBeenCalled();
    await act(async () => answer());
    await waitFor(() => expect(router.dismissTo).toHaveBeenCalledWith('/account'));
    expect(screen.queryByLabelText('Order updates')).toBeNull();
  });

  test('turned on when never asked: the system prompt, then this phone is registered', async () => {
    notifications().__state.permission = undetermined;
    notifications().__state.answer = granted;
    setPushEnabled(false);
    serveApi(api());
    await renderWithProviders(<NotificationsScreen />);
    const toggle = await screen.findByLabelText('Order updates');
    await act(async () => fireEvent(toggle, 'valueChange', true));
    expect(notifications().requestPermissionsAsync).toHaveBeenCalled();
    expect(screen.getByLabelText('Order updates').props.value).toBe(true);
    expect(registrations()).toHaveLength(1);
  });

  test('blocked in the phone’s settings: says so, offers Open settings, never shows the prompt', async () => {
    notifications().__state.permission = blocked;
    serveApi(api());
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await renderWithProviders(<NotificationsScreen />);
    expect(await screen.findByText('Notifications are off in your phone’s settings.')).toBeOnTheScreen();
    await settleAnnouncements();
    expect(said()).toEqual([]);
    expect(screen.getByLabelText('Order updates').props.value).toBe(false);
    await act(async () => fireEvent(screen.getByLabelText('Order updates'), 'valueChange', true));
    expect(notifications().requestPermissionsAsync).not.toHaveBeenCalled();
    await userEvent.press(screen.getByRole('button', { name: 'Open settings' }));
    expect(open).toHaveBeenCalled();
    expect(registrations()).toHaveLength(0);
  });

  test('said no once (the system may ask again): the warning shows, and the switch can ask again', async () => {
    notifications().__state.permission = denied;
    notifications().__state.answer = denied;
    serveApi(api());
    await renderWithProviders(<NotificationsScreen />);
    expect(await screen.findByText('Notifications are off in your phone’s settings.')).toBeOnTheScreen();
    await act(async () => fireEvent(screen.getByLabelText('Order updates'), 'valueChange', true));
    expect(notifications().requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Order updates').props.value).toBe(false);
  });
});
