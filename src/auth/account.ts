// The customer's account calls (API_CONTRACT "Auth"; the website's login, register, forgot-password,
// reset-password and change-password pages, and /account/delete). Tokens go to the secure store only
// (src/auth/session.ts), never to MMKV, logs or crash reports. Logging in, registering or closing the
// account changes the session; src/auth/accountData.ts then forgets or loads the customer's data, and
// src/push/register.ts moves this phone's order updates to the customer. Logging out unsubscribes the
// phone first; a closed account's phones are removed by the server.
import type { Customer } from '@/api/checkout';
import { api, authApi, call, passwordApi } from '@/api/client';
import { clearSession, saveSession } from '@/auth/session';
import { forgetPushToken, unsubscribePush } from '@/push/register';

interface LoginAnswer {
  user: Customer;
  token: string;
  refreshToken: string;
  expiresAt?: number | null;
}

async function signIn(answer: LoginAnswer): Promise<Customer> {
  await saveSession({ token: answer.token, refreshToken: answer.refreshToken, expiresAt: answer.expiresAt ?? undefined });
  return answer.user;
}

/** Logs in with an email (when it has "@") or a phone number, exactly as typed, and the password. */
export async function login(emailOrPhone: string, password: string): Promise<Customer> {
  return signIn((await call(api.POST('/api/auth/user-login', { body: { emailOrPhone, password } }))) as unknown as LoginAnswer);
}

export interface Registration {
  name: string;
  email: string;
  phone: string;
  address: string;
  password: string;
}

/** Creates the account and logs in (no confirmation email). */
export async function register(details: Registration): Promise<Customer> {
  return signIn((await call(api.POST('/api/auth/user-register', { body: details }))) as unknown as LoginAnswer);
}

/**
 * Unsubscribes this phone from order updates (before the session ends; offline, later), then ends this
 * session on the server (its refresh token stops working), then on the phone.
 */
export async function logout(): Promise<void> {
  await unsubscribePush().catch(() => undefined);
  try {
    await call(authApi.POST('/api/auth/logout'));
  } catch {
    // Offline, or already ended: the phone forgets the session either way.
  }
  await clearSession();
}

const messageOf = (data: unknown, fallback: string) =>
  data && typeof data === 'object' && typeof (data as { message?: unknown }).message === 'string' ? (data as { message: string }).message : fallback;

/** The same answer whether or not the account exists ("If an account exists with that email…"). */
export async function forgotPassword(email: string): Promise<string> {
  return messageOf(await call(api.POST('/api/auth/forgot-password', { body: { email } })), 'If an account exists with that email, a reset link has been sent.');
}

/** Sets a new password with the emailed link's token (single use); the customer then logs in. */
export async function resetPassword(token: string, newPassword: string): Promise<string> {
  return messageOf(await call(api.POST('/api/auth/reset-password', { body: { token, new_password: newPassword } })), 'Password has been reset successfully');
}

/** Changes the password; this session stays. A wrong current password is a 401 that leaves the session alone. */
export async function changePassword(currentPassword: string, newPassword: string): Promise<string> {
  return messageOf(
    await call(passwordApi.POST('/api/auth/change-password', { body: { current_password: currentPassword, new_password: newPassword } })),
    'Password changed successfully.',
  );
}

/**
 * Closes the account (it is disabled, its email and phone freed, every session ended on the server), then
 * forgets the session on the phone. No logout call: the server has already ended it.
 */
export async function deleteAccount(password: string): Promise<string> {
  const message = messageOf(await call(passwordApi.DELETE('/api/account', { body: { password } })), 'Your account has been closed.');
  await forgetPushToken();
  await clearSession();
  return message;
}
