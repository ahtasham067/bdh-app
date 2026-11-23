// "Shipping information" (designs 13, 14, 14b; the website's checkout): a guest's "No account needed",
// the full name, the email (optional), the phone (a Pakistani mobile), and the address; a logged-in
// customer also picks one of the addresses they saved (it fills the address and its pin), removes one,
// or saves this one ("Name it", at most 5 saved). Each field says what is wrong with it under it.
import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { MAX_SAVED_ADDRESSES, type SavedAddress } from '@/api/checkout';
import { Checkbox, RadioCard } from '@/components/ui/Choice';
import { IconButton } from '@/components/ui/IconButton';
import { TextField } from '@/components/ui/TextField';
import { font } from '@/theme/fonts';
import { colors, shadowCard } from '@/theme/tokens';
import { type } from '@/theme/type';

export interface ContactForm {
  name: string;
  email: string;
  phone: string;
  address: string;
}

export type FieldErrors = Partial<Record<keyof ContactForm, string>>;

export const SAVE_LIMIT_MESSAGE = 'You can save at most 5 addresses. Remove one first.';

export function ShippingCard({
  guest,
  form,
  errors,
  onChange,
  addresses,
  savedId,
  onPick,
  onRemove,
  saveThis,
  onSaveThis,
  label,
  onLabel,
}: {
  guest: boolean;
  form: ContactForm;
  errors: FieldErrors;
  onChange: (field: keyof ContactForm, value: string) => void;
  addresses: SavedAddress[];
  savedId: number | null;
  onPick: (address: SavedAddress) => void;
  onRemove: (address: SavedAddress) => void;
  saveThis: boolean;
  onSaveThis: (save: boolean) => void;
  label: string;
  onLabel: (label: string) => void;
}) {
  const full = addresses.length >= MAX_SAVED_ADDRESSES;
  return (
    <View style={styles.card} testID="shipping-card">
      <Text style={type.cardTitle} accessibilityRole="header">
        Shipping information
      </Text>
      {guest ? (
        <Text style={[type.small, styles.soft]}>
          No account needed.{' '}
          <Text style={styles.link} accessibilityRole="link" onPress={() => router.navigate('/account')}>
            Have one? Log in
          </Text>
        </Text>
      ) : null}
      <TextField
        label="Full name *"
        value={form.name}
        onChangeText={(value) => onChange('name', value)}
        error={errors.name}
        autoComplete="name"
        textContentType="name"
      />
      <TextField
        label="Email (optional)"
        value={form.email}
        onChangeText={(value) => onChange('email', value)}
        error={errors.email}
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
      />
      <TextField
        label="Phone number *"
        value={form.phone}
        onChangeText={(value) => onChange('phone', value)}
        error={errors.phone}
        hint="A Pakistani mobile number, like 0300 1234567"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
      />
      {!guest && addresses.length > 0 ? (
        <View style={styles.saved} accessibilityLabel="Saved addresses">
          <Text style={type.label}>Your saved addresses</Text>
          {addresses.map((entry) => (
            <RadioCard
              key={entry.id}
              title={entry.label}
              sub={entry.address}
              selected={savedId === entry.id}
              onPress={() => onPick(entry)}
              right={
                <IconButton label={`Remove saved address ${entry.label}`} background="transparent" onPress={() => onRemove(entry)}>
                  <X size={18} color={colors.inkMuted} strokeWidth={2} />
                </IconButton>
              }
            />
          ))}
        </View>
      ) : null}
      <TextField
        label="Address *"
        value={form.address}
        onChangeText={(value) => onChange('address', value)}
        error={errors.address}
        placeholder="House #, street, area and a nearby landmark"
        multiline
        autoComplete="street-address"
        textContentType="fullStreetAddress"
      />
      {!guest && savedId === null ? (
        <>
          <Checkbox label="Save this address to my account" checked={saveThis} onChange={onSaveThis} />
          {saveThis && full ? <Text style={styles.error}>{SAVE_LIMIT_MESSAGE}</Text> : null}
          {saveThis && !full ? <TextField label="Name it" hint="Like Home or Office" value={label} onChangeText={onLabel} maxLength={40} /> : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14, padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  soft: { color: colors.inkSoft },
  link: { ...font(800), color: colors.cobalt, textDecorationLine: 'underline' },
  saved: { gap: 8 },
  error: { ...font(700), fontSize: 13, lineHeight: 18, color: colors.sale },
});
