// Contact us (/contact; design 34; SCREENS_AND_FLOWS "Contact and Help"; the website's /contact): Call
// and WhatsApp, the message form (name, email, subject, message, all required, within the server's
// limits) and the three outlets with Open in Google Maps. Sent: the server's words and the form clears.
// The email service failing (500, 502, 503) points to the phone instead, as the website does. Offline:
// Send message waits, while Call and WhatsApp still work.
// Not drawn from design 34: the embedded map (a map module and a new build; Open in Google Maps covers
// it) and the FAQ answers (the website words them with its own address): Help > FAQ opens them.
import Send from 'lucide-react-native/icons/send';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { CONTACT_LIMITS, sendContactMessage, type ContactMessage } from '@/api/contact';
import { userMessage } from '@/api/errors';
import { ScreenHeader } from '@/components/AppHeader';
import { OutletsCard } from '@/components/home/HomeSections';
import { PhoneIcon, WhatsAppIcon } from '@/components/ink/icons';
import { Screen } from '@/components/Screen';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { STORE_CONTACT } from '@/lib/store-contact';
import { openExternal } from '@/navigation/links';
import { useOnline } from '@/offline/network';
import { font } from '@/theme/fonts';
import { colors, shadowCard } from '@/theme/tokens';
import { type } from '@/theme/type';

const NOT_SENT = `Your message couldn't be sent right now. Please try again later, or call or WhatsApp us on ${STORE_CONTACT.phoneDisplay}.`;
const SEND_MESSAGE = { action: 'send your message', byStatus: { 500: NOT_SENT, 502: NOT_SENT, 503: NOT_SENT } };
const EMPTY: ContactMessage = { name: '', email: '', subject: '', message: '' };

export function ContactScreen() {
  const online = useOnline();
  const [form, setForm] = useState<ContactMessage>(EMPTY);
  const [result, setResult] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const filled = Object.values(form).every((value) => value.trim() !== '');

  const set = (field: keyof ContactMessage) => (value: string) => setForm((now) => ({ ...now, [field]: value }));

  const submit = async () => {
    if (!filled || !online || busy) return;
    setBusy(true);
    setResult(null);
    try {
      setResult({ tone: 'success', text: await sendContactMessage(form) });
      setForm(EMPTY);
    } catch (failure) {
      setResult({ tone: 'error', text: userMessage(failure, SEND_MESSAGE) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header={<ScreenHeader title="Contact us" back />} testID="screen-contact">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={styles.row}>
          <Button
            label="Call"
            tone="outline"
            size="lg"
            style={styles.grow}
            onPress={() => openExternal(STORE_CONTACT.phoneHref)}
            icon={<PhoneIcon size={20} />}
          />
          <Button label="WhatsApp" size="lg" style={styles.grow} onPress={() => openExternal(STORE_CONTACT.whatsappUrl)} icon={<WhatsAppIcon size={20} />} />
        </View>
        <View style={styles.card}>
          <Text style={styles.cardTitle} accessibilityRole="header">
            Send us a message
          </Text>
          <TextField
            label="Name *"
            value={form.name}
            onChangeText={set('name')}
            placeholder="Your name"
            autoComplete="name"
            textContentType="name"
            maxLength={CONTACT_LIMITS.name}
          />
          <TextField
            label="Email *"
            value={form.email}
            onChangeText={set('email')}
            placeholder="your.email@example.com"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            maxLength={CONTACT_LIMITS.email}
          />
          <TextField
            label="Subject *"
            value={form.subject}
            onChangeText={set('subject')}
            placeholder="What is this regarding?"
            maxLength={CONTACT_LIMITS.subject}
          />
          <TextField
            label="Message *"
            value={form.message}
            onChangeText={set('message')}
            placeholder="Your message..."
            multiline
            maxLength={CONTACT_LIMITS.message}
          />
          {result ? <Notice tone={result.tone}>{result.text}</Notice> : null}
          <Button
            label={busy ? 'Sending...' : 'Send message'}
            tone="navy"
            size="lg"
            block
            busy={busy}
            disabled={!filled || !online}
            icon={<Send size={18} color={colors.surface} strokeWidth={2} />}
            onPress={() => void submit()}
          />
        </View>
        <OutletsCard />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 12, paddingBottom: 32, gap: 12 },
  row: { flexDirection: 'row', gap: 10 },
  grow: { flex: 1 },
  card: { gap: 14, padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  cardTitle: { ...type.cardTitle, ...font(900) },
});
