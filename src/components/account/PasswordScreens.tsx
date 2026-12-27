// The password pages (designs 26, 27 and 30; the website's /forgot-password, /reset-password and
// /change-password), with the website's checks and words.
// - Forgot password: the email; the server answers the same whether or not the account exists.
// - Reset password: opened from the email's link (bdh://reset-password?token=…); a new password of at
//   least 8 characters, typed twice; once set, Log in opens after a second.
// - Change password: logged in only; the current password, then the new one twice. The session stays.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { changePassword, forgotPassword, resetPassword } from '@/auth/account';
import { loginHref } from '@/auth/redirect';
import { useSessionStatus } from '@/auth/useSession';
import { userMessage } from '@/api/errors';
import { AuthScreen, FormIntro, FormLink, PasswordField } from '@/components/account/AuthKit';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { OfflineFormNote } from '@/components/ui/States';
import { MIN_PASSWORD_LENGTH, passwordTooShort } from '@/lib/password-policy';
import { useOnline } from '@/offline/network';

const backToLogin = () => router.dismissTo('/login');

/** The error and success notices on top of a form. */
function Notices({ error, success }: { error: string; success: string }) {
  return (
    <>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {success ? (
        <Notice tone="success" announce>
          {success}
        </Notice>
      ) : null}
    </>
  );
}

export function ForgotPasswordScreen() {
  const online = useOnline();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = email.trim() !== '' && online;

  const submit = async () => {
    if (!ready || busy) return;
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      setSuccess(await forgotPassword(email));
    } catch (failure) {
      setError(userMessage(failure, { action: 'send the reset link' }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScreen title="Forgot password" testID="screen-forgot-password">
      <Notices error={error} success={success} />
      <FormIntro>Enter the email address of your account, and we&apos;ll send you a link to reset your password.</FormIntro>
      <TextField
        label="Email address"
        value={email}
        onChangeText={setEmail}
        placeholder="you@example.com"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={() => void submit()}
      />
      <OfflineFormNote />
      <Button label={busy ? 'Sending...' : 'Send reset instructions'} tone="navy" size="lg" block busy={busy} disabled={!ready} onPress={() => void submit()} />
      <FormLink label="Back to log in" onPress={backToLogin} />
    </AuthScreen>
  );
}

/** How long the success message shows before Log in opens (the website's 1 s). */
export const RESET_DONE_DELAY_MS = 1000;

export function ResetPasswordScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const online = useOnline();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ready = password !== '' && confirm !== '' && online && !success;

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const submit = async () => {
    if (!ready || busy) return;
    setError('');
    setSuccess('');
    if (typeof token !== 'string' || !token) {
      setError('This password reset link is incomplete. Please request a new one.');
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`${passwordTooShort()}.`);
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      setSuccess(await resetPassword(token, password));
      timer.current = setTimeout(() => router.replace('/login'), RESET_DONE_DELAY_MS);
    } catch (failure) {
      setError(userMessage(failure, { action: 'reset your password' }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScreen title="Reset password" testID="screen-reset-password">
      <Notices error={error} success={success} />
      <PasswordField
        label="New password"
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••"
        autoComplete="new-password"
        textContentType="newPassword"
        hint="At least 8 characters"
      />
      <PasswordField
        label="Confirm new password"
        value={confirm}
        onChangeText={setConfirm}
        placeholder="••••••••"
        autoComplete="new-password"
        textContentType="newPassword"
      />
      {success ? null : <OfflineFormNote />}
      <Button label={busy ? 'Resetting...' : 'Reset password'} tone="navy" size="lg" block busy={busy} disabled={!ready} onPress={() => void submit()} />
      <FormLink label="Back to log in" onPress={backToLogin} />
    </AuthScreen>
  );
}

export function ChangePasswordScreen() {
  const status = useSessionStatus();
  const online = useOnline();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = current !== '' && password !== '' && confirm !== '' && online;

  // Logged out (or the session ended): Log in first, then back here.
  useEffect(() => {
    if (status === 'signedOut') router.replace(loginHref('/change-password'));
  }, [status]);

  const submit = async () => {
    if (!ready || busy) return;
    setError('');
    setSuccess('');
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`${passwordTooShort('New password')}.`);
      return;
    }
    if (password !== confirm) {
      setError('New password and confirm password do not match.');
      return;
    }
    setBusy(true);
    try {
      setSuccess(await changePassword(current, password));
      setCurrent('');
      setPassword('');
      setConfirm('');
    } catch (failure) {
      setError(userMessage(failure, { action: 'change your password' }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScreen title="Change password" testID="screen-change-password">
      <Notices error={error} success={success} />
      <PasswordField
        label="Current password"
        value={current}
        onChangeText={setCurrent}
        placeholder="Current password"
        autoComplete="current-password"
        textContentType="password"
      />
      <PasswordField
        label="New password"
        value={password}
        onChangeText={setPassword}
        placeholder="New password"
        autoComplete="new-password"
        textContentType="newPassword"
        hint="At least 8 characters"
      />
      <PasswordField
        label="Confirm new password"
        value={confirm}
        onChangeText={setConfirm}
        placeholder="Confirm new password"
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <OfflineFormNote />
      <Button label={busy ? 'Saving...' : 'Change password'} tone="navy" size="lg" block busy={busy} disabled={!ready} onPress={() => void submit()} />
    </AuthScreen>
  );
}
