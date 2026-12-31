// The account forms' frame (design screens-b.js authScreen: the title in the header, one white card with
// a notice on top, the fields, the navy button and the links), the password field with its eye, and the
// links under a form. The website's FormCard and PasswordInput, drawn for the phone.
import Eye from 'lucide-react-native/icons/eye';
import EyeOff from 'lucide-react-native/icons/eye-off';
import { forwardRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ScreenHeader } from '@/components/AppHeader';
import { Screen } from '@/components/Screen';
import { IconButton } from '@/components/ui/IconButton';
import { TextField, type TextFieldProps, type TextFieldRef } from '@/components/ui/TextField';
import { TextLink } from '@/components/ui/TextLink';
import { font } from '@/theme/fonts';
import { colors, shadowCard, space } from '@/theme/tokens';
import { type } from '@/theme/type';

/** A form screen inside the Account tab: Back, the title, then the card. */
export function AuthScreen({ title, children, testID }: { title: string; children: ReactNode; testID?: string }) {
  return (
    <Screen header={<ScreenHeader title={title} back />} testID={testID}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={styles.card}>{children}</View>
      </ScrollView>
    </Screen>
  );
}

/** The grey line under a form's title ("Sign in to your account to access your cart and orders"). */
export function FormIntro({ children }: { children: string }) {
  return <Text style={[type.body, styles.soft]}>{children}</Text>;
}

/** A password with the eye that shows it (the website's PasswordInput). */
export const PasswordField = forwardRef<TextFieldRef, Omit<TextFieldProps, 'secureTextEntry' | 'right'>>(function PasswordField(props, ref) {
  const [shown, setShown] = useState(false);
  return (
    <TextField
      ref={ref}
      autoCapitalize="none"
      autoCorrect={false}
      {...props}
      secureTextEntry={!shown}
      right={
        <IconButton label={shown ? 'Hide password' : 'Show password'} onPress={() => setShown((now) => !now)} size={36}>
          {shown ? <EyeOff size={20} color={colors.inkMuted} strokeWidth={2} /> : <Eye size={20} color={colors.inkMuted} strokeWidth={2} />}
        </IconButton>
      }
    />
  );
});

/** An underlined link on its own line, centred ("Forgot password?", "Back to log in"). */
export function FormLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <View style={styles.formLink}>
      <TextLink label={label} size="md" onPress={onPress} />
    </View>
  );
}

/** "Don't have an account? Register": a question and its link, centred. */
export function FormQuestion({ question, link, onPress }: { question: string; link: string; onPress: () => void }) {
  return (
    <Text style={[type.body, styles.soft, styles.center]}>
      {question}{' '}
      <Text style={styles.link} accessibilityRole="link" onPress={onPress} suppressHighlighting>
        {link}
      </Text>
    </Text>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 32 },
  card: { gap: 16, padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  soft: { color: colors.inkSoft },
  center: { textAlign: 'center', alignSelf: 'center' },
  // Its 44 dp reach into the gaps around it, so that the words sit where a line of text would.
  formLink: { alignSelf: 'center', marginVertical: -space.sm },
  link: { ...font(800), fontSize: 15, lineHeight: 22, color: colors.cobalt, textDecorationLine: 'underline' },
});
