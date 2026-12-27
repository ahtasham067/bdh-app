// Log in (design 24, 52-rate-limited; the website's /login): email or phone and password. A page that
// needs a login sends the customer here with ?redirect= and its reason on top ("Please log in to see
// your orders."); the server's words when it refuses ("Invalid email/phone number or password.", the
// 429 "Too many attempts…"). Tokens go to the secure store only (src/auth/account.ts).
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useRef, useState } from 'react';

import { login } from '@/auth/account';
import { afterSignIn, loginReason, safeRedirectPath } from '@/auth/redirect';
import { userMessage } from '@/api/errors';
import { AuthScreen, FormIntro, FormLink, FormQuestion, PasswordField } from '@/components/account/AuthKit';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField, type TextFieldRef } from '@/components/ui/TextField';
import { OfflineFormNote } from '@/components/ui/States';
import { useOnline } from '@/offline/network';

const LOG_IN = { action: 'log in' };

/** Register with the same next page, so checkout (or My orders) still follows. */
export const withRedirect = (path: '/login' | '/register', redirect: string | null): Href =>
  (redirect ? `${path}?redirect=${encodeURIComponent(redirect)}` : path) as Href;

export function LoginScreen() {
  const params = useLocalSearchParams<{ redirect?: string }>();
  const redirect = safeRedirectPath(params.redirect);
  const online = useOnline();
  const [emailOrPhone, setEmailOrPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<TextFieldRef>(null);
  const ready = emailOrPhone.trim() !== '' && password !== '' && online;

  const submit = async () => {
    if (!ready || busy) return;
    setError('');
    setBusy(true);
    try {
      await login(emailOrPhone, password);
      afterSignIn(redirect);
    } catch (failure) {
      setError(userMessage(failure, LOG_IN));
      setBusy(false);
    }
  };

  return (
    <AuthScreen title="Log in to your account" testID="screen-login">
      {error ? <Notice tone="error">{error}</Notice> : redirect ? <Notice tone="info">{loginReason(redirect)}</Notice> : null}
      <FormIntro>Sign in to your account to access your cart and orders</FormIntro>
      <TextField
        label="Email address or phone number"
        value={emailOrPhone}
        onChangeText={setEmailOrPhone}
        placeholder="your@email.com or 0300xxxxxxx"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        keyboardType="email-address"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        testID="login-id"
      />
      <PasswordField
        ref={passwordRef}
        label="Password"
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••"
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
        testID="login-password"
      />
      <OfflineFormNote />
      <Button
        label={busy ? 'Logging in...' : 'Log in'}
        tone="navy"
        size="lg"
        block
        busy={busy}
        disabled={!ready}
        onPress={() => void submit()}
        testID="login-submit"
      />
      <FormLink label="Forgot password?" onPress={() => router.push('/forgot-password')} />
      <FormQuestion question="Don't have an account?" link="Register" onPress={() => router.push(withRedirect('/register', redirect))} />
    </AuthScreen>
  );
}
