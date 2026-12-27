// Delete account (design 32; the website's /account/delete; API_CONTRACT M0c): logged in only. It says
// what closing does (ACCOUNT_CLOSING_TEXT), asks for the password and closes the account with
// DELETE /api/account. A wrong password is "Password is incorrect." and the customer stays logged in.
// Closed: the session is gone from the phone and the website's "Account closed" view shows.
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { deleteAccount } from '@/auth/account';
import { loginHref } from '@/auth/redirect';
import { useSessionStatus } from '@/auth/useSession';
import { userMessage } from '@/api/errors';
import { AuthScreen, PasswordField } from '@/components/account/AuthKit';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { OfflineFormNote } from '@/components/ui/States';
import { ACCOUNT_CLOSED_MESSAGE, ACCOUNT_CLOSING_TEXT } from '@/lib/account-closing';
import { openSitePage, SITE_PAGES } from '@/navigation/links';
import { useOnline } from '@/offline/network';
import { font } from '@/theme/fonts';
import { colors } from '@/theme/tokens';
import { type } from '@/theme/type';

export function DeleteAccountScreen() {
  const status = useSessionStatus();
  const online = useOnline();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [closed, setClosed] = useState<string | null>(null);
  // Set while closing: the session ends before the answer is shown, which mustn't send them to Log in.
  const closing = useRef(false);

  useEffect(() => {
    if (status === 'signedOut' && !closing.current) router.replace(loginHref('/account/delete'));
  }, [status]);

  const submit = async () => {
    if (!password || !online || busy) return;
    setError('');
    setBusy(true);
    closing.current = true;
    try {
      setClosed(await deleteAccount(password));
      setPassword('');
    } catch (failure) {
      closing.current = false;
      setError(userMessage(failure, { action: 'delete your account' }));
    } finally {
      setBusy(false);
    }
  };

  if (closed) {
    return (
      <AuthScreen title="Delete account" testID="screen-account-closed">
        <Text style={styles.title} accessibilityRole="header">
          Account closed
        </Text>
        <Notice tone="success" announce>
          {closed || ACCOUNT_CLOSED_MESSAGE}
        </Notice>
        <Text style={[type.body, styles.soft]}>You can still order as a guest, or create a new account with the same email address or phone number.</Text>
        <Button label="Go to the home page" size="lg" block onPress={() => router.navigate('/')} />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Delete account" testID="screen-delete-account">
      <Text style={styles.title} accessibilityRole="header">
        Delete your account
      </Text>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Text style={[type.body, styles.soft]}>{ACCOUNT_CLOSING_TEXT}</Text>
      <PasswordField
        label="Password"
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••"
        autoComplete="current-password"
        textContentType="password"
      />
      <OfflineFormNote />
      <Button
        label={busy ? 'Deleting...' : 'Delete account'}
        tone="danger"
        size="lg"
        block
        busy={busy}
        disabled={!password || !online}
        onPress={() => void submit()}
      />
      <Button
        label="Keep my account"
        tone="outline"
        size="lg"
        block
        disabled={busy}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/account'))}
      />
      <Text style={[type.small, styles.soft, styles.center]}>
        What we keep and why:{' '}
        <Text style={styles.link} accessibilityRole="link" onPress={() => void openSitePage(SITE_PAGES.privacyPolicy)}>
          our privacy policy
        </Text>
      </Text>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  title: { ...type.cardTitle, ...font(900) },
  soft: { color: colors.inkSoft },
  center: { textAlign: 'center' },
  link: { ...font(800), color: colors.cobalt, textDecorationLine: 'underline' },
});
