// Create your account (designs 25 and 25b-register-error; the website's /register): name, email, phone,
// address, password and its confirmation. The passwords must match before it is sent; the server's
// refusals (422 `errors`) show on top as the website says them, and each also under its own field. The
// account works at once: it logs in, then goes where the customer was headed.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { register, type Registration } from '@/auth/account';
import { afterSignIn, safeRedirectPath } from '@/auth/redirect';
import { errorList, userMessage } from '@/api/errors';
import { AuthScreen, FormIntro, FormQuestion, PasswordField } from '@/components/account/AuthKit';
import { withRedirect } from '@/components/account/LoginScreen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { OfflineFormNote } from '@/components/ui/States';
import { useOnline } from '@/offline/network';

const REGISTER = { action: 'create your account' };
const MISMATCH = "The passwords don't match. Please type the same password twice.";

type Field = keyof Registration;

/** The field a server message is about, by its first word ("Email has already been taken"). */
export function fieldOf(message: string): Field | null {
  const word = message.trim().split(/\s+/)[0]?.toLowerCase();
  if (word === 'name' || word === 'full') return 'name';
  if (word === 'email') return 'email';
  if (word === 'phone') return 'phone';
  if (word === 'address') return 'address';
  if (word === 'password') return 'password';
  return null;
}

export function RegisterScreen() {
  const params = useLocalSearchParams<{ redirect?: string }>();
  const redirect = safeRedirectPath(params.redirect);
  const online = useOnline();
  const [form, setForm] = useState<Registration>({ name: '', email: '', phone: '', address: '', password: '' });
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const filled = Object.values(form).every((value) => value.trim() !== '') && confirm !== '';
  const ready = filled && online;

  const set = (field: Field) => (value: string) => {
    setForm((now) => ({ ...now, [field]: value }));
    setFieldErrors((now) => ({ ...now, [field]: undefined }));
  };

  const submit = async () => {
    if (!ready || busy) return;
    setError('');
    setFieldErrors({});
    if (form.password !== confirm) {
      setError(MISMATCH);
      return;
    }
    setBusy(true);
    try {
      await register(form);
      afterSignIn(redirect);
    } catch (failure) {
      setError(userMessage(failure, REGISTER));
      const byField: Partial<Record<Field, string>> = {};
      for (const message of errorList(failure)) {
        const field = fieldOf(message);
        if (field && !byField[field]) byField[field] = message;
      }
      setFieldErrors(byField);
      setBusy(false);
    }
  };

  return (
    <AuthScreen title="Create your account" testID="screen-register">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <FormIntro>Join us to shop and see your orders</FormIntro>
      <TextField
        label="Full name"
        value={form.name}
        onChangeText={set('name')}
        placeholder="Your Name"
        autoComplete="name"
        textContentType="name"
        error={fieldErrors.name}
        testID="register-name"
      />
      <TextField
        label="Email address"
        value={form.email}
        onChangeText={set('email')}
        placeholder="your@email.com"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        error={fieldErrors.email}
        testID="register-email"
      />
      <TextField
        label="Phone number"
        value={form.phone}
        onChangeText={set('phone')}
        placeholder="0300xxxxxxx"
        autoComplete="tel"
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        error={fieldErrors.phone}
        testID="register-phone"
      />
      <TextField
        label="Address"
        value={form.address}
        onChangeText={set('address')}
        placeholder="Your delivery address"
        autoComplete="street-address"
        textContentType="fullStreetAddress"
        multiline
        error={fieldErrors.address}
        testID="register-address"
      />
      <PasswordField
        label="Password"
        value={form.password}
        onChangeText={set('password')}
        placeholder="••••••••"
        autoComplete="new-password"
        textContentType="newPassword"
        hint="At least 8 characters"
        error={fieldErrors.password}
        testID="register-password"
      />
      <PasswordField
        label="Confirm password"
        value={confirm}
        onChangeText={setConfirm}
        placeholder="••••••••"
        autoComplete="new-password"
        textContentType="newPassword"
        testID="register-confirm"
      />
      <OfflineFormNote />
      <Button
        label={busy ? 'Creating account...' : 'Create account'}
        tone="navy"
        size="lg"
        block
        busy={busy}
        disabled={!ready}
        onPress={() => void submit()}
        testID="register-submit"
      />
      <FormQuestion question="Already have an account?" link="Log in" onPress={() => router.dismissTo(withRedirect('/login', redirect))} />
    </AuthScreen>
  );
}
