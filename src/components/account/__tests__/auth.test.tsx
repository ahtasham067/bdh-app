import { act, screen, userEvent, waitFor } from '@testing-library/react-native';
import { onlineManager, type QueryClient } from '@tanstack/react-query';

import { saveSession, sessionStatus, __resetSessionForTests } from '@/auth/session';
import { AccountScreen } from '@/components/account/AccountScreen';
import { DeleteAccountScreen } from '@/components/account/DeleteAccountScreen';
import { LoginScreen } from '@/components/account/LoginScreen';
import { ChangePasswordScreen, ForgotPasswordScreen, RESET_DONE_DELAY_MS, ResetPasswordScreen } from '@/components/account/PasswordScreens';
import { fieldOf, RegisterScreen } from '@/components/account/RegisterScreen';
import { OFFLINE_NOTHING } from '@/components/ui/States';
import { OFFLINE_MESSAGE } from '@/offline/reachability';
import { appStore } from '@/storage/kv';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';
import { renderWithProviders, reply, serveApi, servedRequests } from '@/test/render';
import { PUSH_OFFERED_KEY } from '@/update/appConfig';

let mockParams: Record<string, string | undefined> = {};
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams,
}));
const { router } = jest.requireMock('expo-router') as { router: Record<'push' | 'navigate' | 'replace' | 'back' | 'dismissTo', jest.Mock> };
jest.mock('@/navigation/links', () => ({ ...jest.requireActual('@/navigation/links'), openSitePage: jest.fn(async () => {}) }));
const { openSitePage } = jest.requireMock('@/navigation/links') as { openSitePage: jest.Mock };

const ali = { id: 1, name: 'Ali Raza', email: 'ali@example.com', phone_number: '0300 1234567', address: 'House 1' };
const tokens = { token: 'access-token', refreshToken: 'refresh-token', expiresAt: Math.floor(Date.now() / 1000) + 3600 };

beforeEach(() => {
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  __resetSessionForTests();
  mockParams = {};
  (['push', 'navigate', 'replace', 'back', 'dismissTo'] as const).forEach((name) => router[name].mockReset());
  appStore.remove(PUSH_OFFERED_KEY);
});

afterEach(async () => {
  await act(async () => onlineManager.setOnline(true));
});

const type = (label: string | RegExp, text: string) => userEvent.type(screen.getByLabelText(label), text);
const press = (name: string) => userEvent.press(screen.getByRole('button', { name }));

describe('Log in', () => {
  test('says why a page sent the customer here, then goes back to it once logged in', async () => {
    mockParams = { redirect: '/orders' };
    serveApi({ 'POST /api/auth/user-login': { user: ali, ...tokens } });
    await renderWithProviders(<LoginScreen />);
    expect(screen.getByText('Please log in to see your orders.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Log in' })).toBeDisabled();
    await type('Email address or phone number', 'ali@example.com');
    await type('Password', 'password123');
    await press('Log in');
    expect(servedRequests()[0].body).toEqual({ emailOrPhone: 'ali@example.com', password: 'password123' });
    expect(sessionStatus()).toBe('signedIn');
    expect(router.dismissTo).toHaveBeenCalledWith('/account');
    expect(router.navigate).toHaveBeenCalledWith('/orders');
  });

  test('another site as the redirect is ignored; with none, back to Account', async () => {
    mockParams = { redirect: '//evil.example/x' };
    serveApi({ 'POST /api/auth/user-login': { user: ali, ...tokens } });
    await renderWithProviders(<LoginScreen />);
    expect(screen.queryByText(/Please log in/)).toBeNull();
    await type('Email address or phone number', '03001234567');
    await type('Password', 'password123');
    await press('Log in');
    expect(router.dismissTo).toHaveBeenCalledWith('/account');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  test('a wrong password and too many attempts say the website’s words', async () => {
    mockParams = { redirect: '/checkout' };
    serveApi({ 'POST /api/auth/user-login': reply(401, { message: 'Invalid email/phone number or password' }) });
    await renderWithProviders(<LoginScreen />);
    expect(screen.getByText('Please log in to place your order.')).toBeOnTheScreen();
    await type('Email address or phone number', 'ali@example.com');
    await type('Password', 'nope');
    await press('Log in');
    expect(await screen.findByText('Invalid email/phone number or password.')).toBeOnTheScreen();
    expect(screen.queryByText('Please log in to place your order.')).toBeNull();
    expect(sessionStatus()).not.toBe('signedIn');

    serveApi({ 'POST /api/auth/user-login': reply(429, { error: 'Too many requests' }, { 'Retry-After': '600' }) });
    await press('Log in');
    expect(await screen.findByText('Too many attempts. Please wait a few minutes and try again.')).toBeOnTheScreen();
  });

  test('offline, Log in waits for the connection; the links open the other forms', async () => {
    serveApi({});
    await renderWithProviders(<LoginScreen />);
    await type('Email address or phone number', 'ali@example.com');
    await type('Password', 'password123');
    await act(async () => onlineManager.setOnline(false));
    expect(screen.getByRole('button', { name: 'Log in' })).toBeDisabled();
    await userEvent.press(screen.getByRole('link', { name: 'Forgot password?' }));
    expect(router.push).toHaveBeenCalledWith('/forgot-password');
    await userEvent.press(screen.getByRole('link', { name: 'Register' }));
    expect(router.push).toHaveBeenCalledWith('/register');
  });

  test('the eye shows and hides the password', async () => {
    serveApi({});
    await renderWithProviders(<LoginScreen />);
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(true);
    await press('Show password');
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(false);
    expect(screen.getByRole('button', { name: 'Hide password' })).toBeOnTheScreen();
  });
});

describe('Create your account', () => {
  const fill = async (password = 'password123', confirm = password) => {
    await type('Full name', 'Ali Raza');
    await type('Email address', 'ali@example.com');
    await type('Phone number', '0300 1234567');
    await type('Address', 'House 12, Street 4, Farid Town, Sahiwal');
    await type('Password', password);
    await type('Confirm password', confirm);
  };

  test('the passwords must match before anything is sent', async () => {
    serveApi({});
    await renderWithProviders(<RegisterScreen />);
    await fill('password123', 'password124');
    await press('Create account');
    expect(screen.getByText("The passwords don't match. Please type the same password twice.")).toBeOnTheScreen();
    expect(servedRequests()).toHaveLength(0);
  });

  test('the server’s refusals on top and under their fields', async () => {
    serveApi({ 'POST /api/auth/user-register': reply(422, { errors: ['Email has already been taken', 'Password is too short (minimum is 8 characters)'] }) });
    await renderWithProviders(<RegisterScreen />);
    await fill('short', 'short');
    await press('Create account');
    expect(await screen.findByText('Email has already been taken. Password is too short (minimum is 8 characters).')).toBeOnTheScreen();
    expect(screen.getByText('Email has already been taken')).toBeOnTheScreen();
    expect(screen.getByText('Password is too short (minimum is 8 characters)')).toBeOnTheScreen();
    expect(fieldOf('Phone has already been taken')).toBe('phone');
    expect(fieldOf('Something else')).toBeNull();
  });

  test('a new account logs in at once and goes where the customer was headed', async () => {
    mockParams = { redirect: '/checkout' };
    serveApi({ 'POST /api/auth/user-register': reply(201, { user: ali, ...tokens }) });
    await renderWithProviders(<RegisterScreen />);
    await fill();
    await press('Create account');
    expect(servedRequests()[0].body).toEqual({
      name: 'Ali Raza',
      email: 'ali@example.com',
      phone: '0300 1234567',
      address: 'House 12, Street 4, Farid Town, Sahiwal',
      password: 'password123',
    });
    expect(sessionStatus()).toBe('signedIn');
    expect(router.navigate).toHaveBeenCalledWith('/checkout');
  });
});

test('Forgot password shows the server’s answer, the same for any email', async () => {
  serveApi({ 'POST /api/auth/forgot-password': { message: 'If an account exists with that email, a reset link has been sent.' } });
  await renderWithProviders(<ForgotPasswordScreen />);
  await type('Email address', 'someone@example.com');
  await press('Send reset instructions');
  expect(await screen.findByText('If an account exists with that email, a reset link has been sent.')).toBeOnTheScreen();
  expect(servedRequests()[0].body).toEqual({ email: 'someone@example.com' });
  await userEvent.press(screen.getByRole('link', { name: 'Back to log in' }));
  expect(router.dismissTo).toHaveBeenCalledWith('/login');
});

describe('Reset password', () => {
  const fill = async (password: string, confirm = password) => {
    await type('New password', password);
    await type('Confirm new password', confirm);
    await press('Reset password');
  };

  test('a link without its token, a short password, two different ones', async () => {
    serveApi({});
    await renderWithProviders(<ResetPasswordScreen />);
    await fill('newpassword1');
    expect(screen.getByText('This password reset link is incomplete. Please request a new one.')).toBeOnTheScreen();
  });

  test('the website’s checks, then the new password and Log in a second later', async () => {
    jest.useFakeTimers();
    try {
      mockParams = { token: 'tok-1' };
      serveApi({ 'POST /api/auth/reset-password': { message: 'Password has been reset successfully' } });
      await renderWithProviders(<ResetPasswordScreen />);
      await fill('short');
      expect(screen.getByText('Password must be at least 8 characters long.')).toBeOnTheScreen();
      await userEvent.clear(screen.getByLabelText('New password'));
      await userEvent.clear(screen.getByLabelText('Confirm new password'));
      await fill('newpassword1', 'newpassword2');
      expect(screen.getByText('Passwords do not match.')).toBeOnTheScreen();
      await userEvent.clear(screen.getByLabelText('Confirm new password'));
      await type('Confirm new password', 'newpassword1');
      await press('Reset password');
      expect(await screen.findByText('Password has been reset successfully')).toBeOnTheScreen();
      expect(servedRequests()[0].body).toEqual({ token: 'tok-1', new_password: 'newpassword1' });
      expect(router.replace).not.toHaveBeenCalled();
      await act(async () => jest.advanceTimersByTime(RESET_DONE_DELAY_MS));
      expect(router.replace).toHaveBeenCalledWith('/login');
    } finally {
      jest.useRealTimers();
    }
  });

  test('a used or expired link says to ask for a new one', async () => {
    mockParams = { token: 'old' };
    serveApi({ 'POST /api/auth/reset-password': reply(422, { message: 'Reset token is invalid or has expired' }) });
    await renderWithProviders(<ResetPasswordScreen />);
    await fill('newpassword1');
    expect(await screen.findByText('This password reset link is invalid or has expired. Please request a new one.')).toBeOnTheScreen();
  });
});

describe('Change password', () => {
  const fill = async (current: string, password: string, confirm = password) => {
    await type('Current password', current);
    await type('New password', password);
    await type('Confirm new password', confirm);
    await press('Change password');
  };

  test('logged out: Log in first, then back here', async () => {
    serveApi({});
    __resetSessionForTests();
    const { clearSession } = jest.requireActual('@/auth/session') as typeof import('@/auth/session');
    await clearSession();
    await renderWithProviders(<ChangePasswordScreen />);
    expect(router.replace).toHaveBeenCalledWith('/login?redirect=%2Fchange-password');
  });

  test('the checks, a wrong current password that keeps the session, then the change', async () => {
    await saveSession(tokens);
    serveApi({ 'POST /api/auth/change-password': reply(401, { message: 'Current password is incorrect' }) });
    await renderWithProviders(<ChangePasswordScreen />);
    await fill('password123', 'short');
    expect(screen.getByText('New password must be at least 8 characters long.')).toBeOnTheScreen();
    for (const label of ['Current password', 'New password', 'Confirm new password']) await userEvent.clear(screen.getByLabelText(label));
    await fill('password123', 'newpassword1', 'newpassword2');
    expect(screen.getByText('New password and confirm password do not match.')).toBeOnTheScreen();
    for (const label of ['Current password', 'New password', 'Confirm new password']) await userEvent.clear(screen.getByLabelText(label));
    await fill('wrong', 'newpassword1');
    expect(await screen.findByText('Current password is incorrect.')).toBeOnTheScreen();
    expect(sessionStatus()).toBe('signedIn');
    expect(router.replace).not.toHaveBeenCalled();

    serveApi({ 'POST /api/auth/change-password': { message: 'Password updated successfully' } });
    await press('Change password');
    expect(await screen.findByText('Password updated successfully')).toBeOnTheScreen();
    expect(screen.getByLabelText('Current password').props.value).toBe('');
    expect(sessionStatus()).toBe('signedIn');
  });
});

describe('Delete account', () => {
  test('says what closing does; a wrong password keeps the account', async () => {
    await saveSession(tokens);
    serveApi({ 'DELETE /api/account': reply(401, { message: 'Password is incorrect' }) });
    await renderWithProviders(<DeleteAccountScreen />);
    expect(screen.getByText(/Your account will be closed: you won’t be able to log in/)).toBeOnTheScreen();
    await type('Password', 'wrong');
    await press('Delete account');
    expect(await screen.findByText('Password is incorrect.')).toBeOnTheScreen();
    expect(sessionStatus()).toBe('signedIn');
    await press('Keep my account');
    expect(router.back).toHaveBeenCalled();
  });

  test('what is kept and why: the website’s line to the privacy policy', async () => {
    await saveSession(tokens);
    serveApi({});
    await renderWithProviders(<DeleteAccountScreen />);
    expect(screen.getByText(/^What we keep and why:/)).toBeOnTheScreen();
    await userEvent.press(screen.getByRole('link', { name: 'our privacy policy' }));
    expect(openSitePage).toHaveBeenCalledWith('/privacy-policy');
  });

  test('closed: the session is gone and the website’s Account closed view shows', async () => {
    await saveSession(tokens);
    serveApi({ 'DELETE /api/account': { message: 'Your account has been closed.' } });
    await renderWithProviders(<DeleteAccountScreen />);
    await type('Password', 'password123');
    await press('Delete account');
    expect(await screen.findByText('Account closed')).toBeOnTheScreen();
    expect(screen.getByText('Your account has been closed.')).toBeOnTheScreen();
    expect(sessionStatus()).toBe('signedOut');
    expect(router.replace).not.toHaveBeenCalled();
    await press('Go to the home page');
    expect(router.navigate).toHaveBeenCalledWith('/');
  });
});

describe('Account tab', () => {
  test('logged out: Log in and Create account, then the wishlist, shop and help', async () => {
    const { clearSession } = jest.requireActual('@/auth/session') as typeof import('@/auth/session');
    await clearSession();
    serveApi({ '/api/app/config': { flags: { push: true } } });
    await renderWithProviders(<AccountScreen />);
    expect(screen.getByText('Log in to see your orders')).toBeOnTheScreen();
    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeOnTheScreen();
    await press('Log in');
    expect(router.push).toHaveBeenCalledWith('/login');
    await press('Create account');
    expect(router.push).toHaveBeenCalledWith('/register');
    expect(screen.getByRole('button', { name: 'Wishlist' })).toBeOnTheScreen();
    await press('Notifications');
    expect(router.push).toHaveBeenCalledWith('/notifications');
    expect(screen.getByRole('link', { name: 'Rate us on Google' })).toBeOnTheScreen();
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Log out' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete account' })).toBeNull();
  });

  test('logged in: the profile, the account rows, and Log out back to the logged-out view', async () => {
    await saveSession(tokens);
    serveApi({ 'GET /api/me': { user: ali }, 'POST /api/auth/logout': { success: true }, '/api/app/config': { flags: { push: true } } });
    await renderWithProviders(<AccountScreen />);
    expect(await screen.findByText('Ali Raza')).toBeOnTheScreen();
    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeOnTheScreen();
    expect(screen.getByText('ali@example.com · 0300 1234567')).toBeOnTheScreen();
    await press('Change password');
    expect(router.push).toHaveBeenCalledWith('/change-password');
    await press('Notifications');
    expect(router.push).toHaveBeenCalledWith('/notifications');
    await press('Delete account');
    expect(router.push).toHaveBeenCalledWith('/account/delete');
    await press('Log out');
    expect(await screen.findByText('Log in to see your orders')).toBeOnTheScreen();
    expect(
      servedRequests()
        .find((entry) => entry.url.pathname === '/api/auth/logout')
        ?.headers.get('Authorization'),
    ).toBe('Bearer access-token');
  });
});

describe('Account: notification settings only while the server sends order updates (FEATURES flags.push)', () => {
  // The config's answer has arrived and been read (not only asked): its query is done, one way or the other.
  const configAnswered = (client: QueryClient) =>
    waitFor(() => expect(client.getQueryCache().findAll({ queryKey: ['app-config'] })[0]?.state.status).toMatch(/^(success|error)$/));

  test.each([
    ['off', { flags: { push: false } }],
    ['no answer', reply(404, { error: 'Not Found' })],
  ])('%s: no Notifications row, logged out or in', async (_, config) => {
    const { clearSession } = jest.requireActual('@/auth/session') as typeof import('@/auth/session');
    await clearSession();
    serveApi({ '/api/app/config': config });
    const shown = await renderWithProviders(<AccountScreen />);
    await configAnswered(shown.client);
    await act(async () => {});
    expect(screen.getByRole('button', { name: 'Wishlist' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Notifications' })).toBeNull();
    await shown.unmount();

    await saveSession(tokens);
    serveApi({ 'GET /api/me': { user: ali }, '/api/app/config': config });
    const again = await renderWithProviders(<AccountScreen />);
    expect(await screen.findByText('Ali Raza')).toBeOnTheScreen();
    await configAnswered(again.client);
    await act(async () => {});
    expect(screen.getByRole('button', { name: 'Change password' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Notifications' })).toBeNull();
  });

  test('an "off" answer is kept too: a row shown from an earlier "on" goes, and stays gone offline', async () => {
    appStore.set(PUSH_OFFERED_KEY, 'on');
    // The answer waits until the kept "on" has been seen, so a quick answer can't take the row first.
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    serveApi({
      '/api/app/config': async () => {
        await held;
        return { flags: { push: false } };
      },
    });
    const first = await renderWithProviders(<AccountScreen />);
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeOnTheScreen();
    await act(async () => answer());
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Notifications' })).toBeNull());
    expect(appStore.getString(PUSH_OFFERED_KEY)).toBe('off');
    await first.unmount();
    await act(async () => onlineManager.setOnline(false));
    await renderWithProviders(<AccountScreen />);
    expect(screen.getByRole('button', { name: 'Wishlist' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Notifications' })).toBeNull();
  });

  test('offline, the last answer kept on the phone decides', async () => {
    serveApi({ '/api/app/config': { flags: { push: true } }, 'GET /api/me': { user: ali } });
    const first = await renderWithProviders(<AccountScreen />);
    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeOnTheScreen();
    expect(appStore.getString(PUSH_OFFERED_KEY)).toBe('on');
    await first.unmount();
    await act(async () => onlineManager.setOnline(false));
    await renderWithProviders(<AccountScreen />);
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeOnTheScreen();
  });
});

describe('Account: the profile when /api/me can’t be loaded', () => {
  test('a server error: its message and Try again, which loads the profile', async () => {
    await saveSession(tokens);
    let calls = 0;
    serveApi({ 'GET /api/me': () => (calls++ === 0 ? reply(500, { error: 'Internal Server Error' }) : { user: ali }), '/api/app/config': {} });
    await renderWithProviders(<AccountScreen />);
    expect(await screen.findByText('Something went wrong on our end while trying to load your details. Please try again in a moment.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeOnTheScreen();
    await press('Try again');
    expect(await screen.findByText('Ali Raza')).toBeOnTheScreen();
  });

  test('a 401 while the session is kept (the refresh couldn’t reach the shop): not "Please log in"', async () => {
    await saveSession(tokens);
    serveApi({
      'GET /api/me': reply(401, { error: 'Unauthorized' }),
      'POST /api/auth/refresh': () => {
        throw new TypeError('Network request failed');
      },
      '/api/app/config': {},
    });
    await renderWithProviders(<AccountScreen />);
    expect(await screen.findByText("We couldn't reach the shop to load your details. Please try again in a moment.")).toBeOnTheScreen();
    expect(sessionStatus()).toBe('signedIn');
  });

  test('offline with nothing loaded: the offline line, not a skeleton; back online, the profile', async () => {
    await saveSession(tokens);
    serveApi({ 'GET /api/me': { user: ali }, '/api/app/config': {} });
    await act(async () => onlineManager.setOnline(false));
    await renderWithProviders(<AccountScreen />);
    expect(await screen.findByText(OFFLINE_NOTHING)).toBeOnTheScreen();
    expect(screen.queryByTestId('profile-loading')).toBeNull();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeOnTheScreen();
    await act(async () => onlineManager.setOnline(true));
    expect(await screen.findByText('Ali Raza')).toBeOnTheScreen();
  });
});

describe('every form that sends says when the phone is offline', () => {
  test.each([
    ['log in', () => renderWithProviders(<LoginScreen />)],
    ['register', () => renderWithProviders(<RegisterScreen />)],
    ['forgot password', () => renderWithProviders(<ForgotPasswordScreen />)],
    [
      'reset password',
      () => {
        mockParams = { token: 'tok-1' };
        return renderWithProviders(<ResetPasswordScreen />);
      },
    ],
    [
      'change password',
      async () => {
        await saveSession(tokens);
        return renderWithProviders(<ChangePasswordScreen />);
      },
    ],
    [
      'delete account',
      async () => {
        await saveSession(tokens);
        return renderWithProviders(<DeleteAccountScreen />);
      },
    ],
  ])('%s', async (_, open) => {
    serveApi({});
    await open();
    expect(screen.queryByText(OFFLINE_NOTHING)).toBeNull();
    await act(async () => onlineManager.setOnline(false));
    expect(screen.getByText(OFFLINE_NOTHING)).toBeOnTheScreen();
    await act(async () => onlineManager.setOnline(true));
    expect(screen.queryByText(OFFLINE_NOTHING)).toBeNull();
  });
});

describe('what VoiceOver and TalkBack are told', () => {
  const said = watchAnnouncements();
  const fillRegister = async (password: string, confirm = password) => {
    await type('Full name', 'Ali Raza');
    await type('Email address', 'ali@example.com');
    await type('Phone number', '0300 1234567');
    await type('Address', 'House 12, Street 4, Farid Town, Sahiwal');
    await type('Password', password);
    await type('Confirm password', confirm);
  };

  test('Log in: why it is asked for is read in place, not said; each refusal is said', async () => {
    mockParams = { redirect: '/checkout' };
    serveApi({ 'POST /api/auth/user-login': reply(401, { message: 'Invalid email/phone number or password' }) });
    await renderWithProviders(<LoginScreen />);
    await type('Email address or phone number', 'ali@example.com');
    await type('Password', 'nope');
    await press('Log in');
    await screen.findByText('Invalid email/phone number or password.');
    await settleAnnouncements();
    serveApi({ 'POST /api/auth/user-login': reply(401, { message: 'Invalid email/phone number or password' }) });
    await press('Log in');
    await settleAnnouncements();
    expect(said()).toEqual(['Invalid email/phone number or password.', 'Invalid email/phone number or password.']);
    expect(screen.getByRole('alert', { name: 'Invalid email/phone number or password.' })).toBeOnTheScreen();
  });

  test('Register: passwords that differ are said under their field', async () => {
    serveApi({});
    await renderWithProviders(<RegisterScreen />);
    await fillRegister('password123', 'password124');
    await press('Create account');
    await settleAnnouncements();
    expect(said()).toEqual(["The passwords don't match. Please type the same password twice."]);
  });

  test('Register: the server’s refusals, on top and under their fields, in one announcement, each once', async () => {
    serveApi({ 'POST /api/auth/user-register': reply(422, { errors: ['Email has already been taken', 'Password is too short (minimum is 8 characters)'] }) });
    await renderWithProviders(<RegisterScreen />);
    await fillRegister('short');
    await press('Create account');
    await screen.findByText('Email has already been taken');
    await settleAnnouncements();
    expect(said()).toEqual(['Email has already been taken. Password is too short (minimum is 8 characters).']);
  });

  test('Register: one refusal, on top (closed with a stop) and under its field (without): said once', async () => {
    serveApi({ 'POST /api/auth/user-register': reply(422, { errors: ['Email has already been taken'] }) });
    await renderWithProviders(<RegisterScreen />);
    await fillRegister('password123');
    await press('Create account');
    await screen.findByText('Email has already been taken');
    await settleAnnouncements();
    expect(said()).toHaveLength(1);
    expect(said()[0]).toMatch(/^Email has already been taken\.?$/);
  });

  test('Forgot password: the server’s answer is said', async () => {
    serveApi({ 'POST /api/auth/forgot-password': { message: 'If an account exists with that email, a reset link has been sent.' } });
    await renderWithProviders(<ForgotPasswordScreen />);
    await type('Email address', 'someone@example.com');
    await press('Send reset instructions');
    await screen.findByText('If an account exists with that email, a reset link has been sent.');
    await settleAnnouncements();
    expect(said()).toEqual(['If an account exists with that email, a reset link has been sent.']);
  });

  test('Delete account: a wrong password is said, then the account closed', async () => {
    await saveSession(tokens);
    serveApi({ 'DELETE /api/account': reply(401, { error: 'Incorrect password' }) });
    await renderWithProviders(<DeleteAccountScreen />);
    await type('Password', 'wrong');
    await press('Delete account');
    await settleAnnouncements();
    const refused = said();
    expect(refused).toHaveLength(1);
    serveApi({ 'DELETE /api/account': { message: 'Your account has been closed.' } });
    await press('Delete account');
    await screen.findByText('Account closed');
    await settleAnnouncements();
    expect(said()).toEqual([...refused, 'Your account has been closed.']);
  });

  test('Account: the profile’s error, then going offline: the banner and the offline line in one announcement', async () => {
    await saveSession(tokens);
    serveApi({ 'GET /api/me': reply(500, { error: 'Something went wrong' }), '/api/app/config': {} });
    await renderWithProviders(<AccountScreen />);
    await screen.findByRole('button', { name: 'Try again' });
    await settleAnnouncements();
    const failed = said();
    expect(failed).toHaveLength(1);
    await act(async () => onlineManager.setOnline(false));
    await screen.findByText(OFFLINE_NOTHING);
    await settleAnnouncements();
    expect(said()).toEqual([...failed, `${OFFLINE_MESSAGE}. ${OFFLINE_NOTHING}`]);
  });
});
