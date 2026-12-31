// Account, its forms, notifications, and the shop's own pages on small, normal and large phones and at
// every text size (src/test/layout.ts).
import { screen, userEvent } from '@testing-library/react-native';

import { saveSession, __resetSessionForTests } from '@/auth/session';
import { AccountScreen } from '@/components/account/AccountScreen';
import { DeleteAccountScreen } from '@/components/account/DeleteAccountScreen';
import { LoginScreen } from '@/components/account/LoginScreen';
import { NotificationsScreen } from '@/components/account/NotificationsScreen';
import { ChangePasswordScreen, ForgotPasswordScreen, ResetPasswordScreen } from '@/components/account/PasswordScreens';
import { RegisterScreen } from '@/components/account/RegisterScreen';
import { CatalogNotFound } from '@/components/catalog/NotFound';
import { ClosureDialog } from '@/components/home/ClosureDialog';
import { AboutScreen } from '@/components/shop/AboutScreen';
import { ContactScreen } from '@/components/shop/ContactScreen';
import { StoresScreen } from '@/components/shop/StoresScreen';
import { appStore } from '@/storage/kv';
import { HARD_HOURS, LONG } from '@/test/fixtures';
import { layoutOf, PHONES, problemsOnPhones, setPhone } from '@/test/layout';
import { renderWithProviders, reply, serveApi } from '@/test/render';
import { PUSH_OFFERED_KEY } from '@/update/appConfig';

let mockParams: Record<string, string | undefined> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
  useIsFocused: () => true,
}));

const person = { id: 1, name: LONG.person, email: 'muhammad.abdullah.siddiqui@example.com', phone_number: '0300 1234567', address: LONG.address };
const signIn = () => saveSession({ token: 'access-token', refreshToken: 'refresh-token', expiresAt: Math.floor(Date.now() / 1000) + 3600 });

beforeEach(() => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  __resetSessionForTests();
  mockParams = {};
  appStore.remove(PUSH_OFFERED_KEY);
  appStore.remove('closureNoticeSeen');
  serveApi({
    'GET /api/me': { user: person },
    '/api/app/config': { flags: { push: true } },
    '/api/settings': { freeDeliveryThreshold: 4000, minimumOrderAmount: 0, storeHours: HARD_HOURS },
  });
});

test('Account, logged out and logged in', async () => {
  const { unmount } = await renderWithProviders(<AccountScreen />);
  await screen.findByRole('button', { name: 'Log in' });
  expect(await problemsOnPhones()).toEqual({});
  await unmount();
  await signIn();
  await renderWithProviders(<AccountScreen />);
  await screen.findByText(LONG.person);
  expect(await problemsOnPhones()).toEqual({});
}, 40_000);

test('Log in, with why it is asked for and a refusal', async () => {
  mockParams = { redirect: '/checkout' };
  serveApi({ 'POST /api/auth/user-login': reply(429, { error: 'Too many requests' }, { 'Retry-After': '600' }) });
  await renderWithProviders(<LoginScreen />);
  expect(screen.getByText('Please log in to place your order.')).toBeOnTheScreen();
  expect(await problemsOnPhones()).toEqual({});
  await userEvent.type(screen.getByLabelText('Email address or phone number'), 'ali@example.com');
  await userEvent.type(screen.getByLabelText('Password'), 'password123');
  await userEvent.press(screen.getByRole('button', { name: 'Log in' }));
  await screen.findByText('Too many attempts. Please wait a few minutes and try again.');
  expect(await problemsOnPhones()).toEqual({});
}, 40_000);

test.each([
  ['Create your account', <RegisterScreen key="register" />, {}, false],
  ['Forgot password', <ForgotPasswordScreen key="forgot" />, {}, false],
  ['Reset password', <ResetPasswordScreen key="reset" />, { token: 'abc' }, false],
  ['Change password', <ChangePasswordScreen key="change" />, {}, true],
  ['Delete account', <DeleteAccountScreen key="delete" />, {}, true],
  ['Notifications', <NotificationsScreen key="notifications" />, {}, true],
  ['Contact us', <ContactScreen key="contact" />, {}, false],
  ['Our outlets', <StoresScreen key="stores" />, {}, false],
  ['About us', <AboutScreen key="about" />, {}, false],
  ['Page not found', <CatalogNotFound key="gone" />, {}, false],
])(
  '%s',
  async (_, ui, params, signedIn) => {
    mockParams = params;
    if (signedIn) await signIn();
    await renderWithProviders(ui);
    expect(await problemsOnPhones()).toEqual({});
  },
  40_000,
);

test.each(PHONES)('$width dp, text × $fontScale: Call and WhatsApp on Contact us, each word whole', async (phone) => {
  await setPhone(phone);
  await renderWithProviders(<ContactScreen />);
  const boxes = await layoutOf(phone);
  for (const name of ['Call', 'WhatsApp']) expect(boxes.find((box) => box.kind === 'text' && box.name === name)!.lines).toEqual([name]);
});

test('the notice of a day off', async () => {
  const message = 'We are not accepting orders today because the store is closed for Eid ul Adha.';
  serveApi({ '/api/ordering': { open: false, message, today: '2026-11-23', nextOpenLabel: 'Monday, 30 November' } });
  await renderWithProviders(<ClosureDialog />);
  await screen.findByText('The shop is closed today.');
  expect(await problemsOnPhones()).toEqual({});
}, 30_000);
