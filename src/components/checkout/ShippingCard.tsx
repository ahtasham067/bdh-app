// Who orders and, for a delivery, where (the website's checkout since courier delivery; designs 13, 14,
// 14b for the look): "Your details" (a guest's "No account needed", the full name, the email
// (optional), the phone: a Pakistani mobile), and under Delivery the customer's saved addresses (pick,
// Remove; an address without a listed city asks for one), "City *" from the courier's list, "Address *",
// and "Save this address to my account" with "Name it" (at most 5). Each field says what is wrong under it.
import { router } from 'expo-router';
import X from 'lucide-react-native/icons/x';
import { StyleSheet, Text, View } from 'react-native';

import { MAX_SAVED_ADDRESSES, type SavedAddress } from '@/api/checkout';
import { loginHref } from '@/auth/redirect';
import { CityPicker } from '@/components/checkout/CityPicker';
import { savedAddressLine } from '@/components/checkout/DeliveryChoice';
import { AlertText } from '@/components/ui/AlertText';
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
  /** What was chosen (or saved, or remembered); sent only when it is a city of the list. */
  city: string;
}

export type FieldErrors = Partial<Record<keyof ContactForm, string>>;

export const SAVE_LIMIT_MESSAGE = 'You can save at most 5 addresses. Remove one first.';
export const NO_CITY_SAVED = 'No city saved: choose it below';

/** "Your details": the guest's note, the name, the email and the phone. */
export function DetailsCard({
  guest,
  form,
  errors,
  onChange,
  saved = false,
  onClearSaved,
}: {
  guest: boolean;
  form: ContactForm;
  errors: FieldErrors;
  onChange: (field: keyof ContactForm, value: string) => void;
  /** The form holds a guest's details remembered from their last order (src/checkout/guestDetails.ts). */
  saved?: boolean;
  onClearSaved?: () => void;
}) {
  return (
    <View style={styles.card} testID="details-card">
      <Text style={type.cardTitle} accessibilityRole="header">
        Your details
      </Text>
      {guest ? (
        <Text style={[type.small, styles.soft]}>
          No account needed.{' '}
          <Text style={styles.link} accessibilityRole="link" onPress={() => router.navigate(loginHref('/checkout'))}>
            Have one? Log in
          </Text>
          {saved && onClearSaved ? (
            <>
              {' · '}
              <Text style={styles.link} accessibilityRole="link" onPress={onClearSaved}>
                Not you? Clear saved details
              </Text>
            </>
          ) : null}
        </Text>
      ) : null}
      <TextField
        label="Full name *"
        value={form.name}
        onChangeText={(value) => onChange('name', value)}
        error={errors.name}
        autoComplete="name"
        textContentType="name"
        testID="checkout-name"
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
        testID="checkout-email"
      />
      <TextField
        label="Phone number *"
        value={form.phone}
        onChangeText={(value) => onChange('phone', value)}
        error={errors.phone}
        placeholder="0300 1234567"
        hint="A Pakistani mobile number, like 0300 1234567"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        testID="checkout-phone"
      />
    </View>
  );
}

/** Under Delivery: the saved addresses (customers), the city, the address, and saving this one. */
export function DeliveryFields({
  customer,
  form,
  errors,
  onChange,
  cities,
  city,
  cityHint,
  addresses,
  savedId,
  onPick,
  onRemove,
  saveThis,
  onSaveThis,
  label,
  onLabel,
}: {
  customer: boolean;
  form: ContactForm;
  errors: FieldErrors;
  onChange: (field: keyof ContactForm, value: string) => void;
  cities: readonly string[];
  /** The chosen city as the list writes it; '' for none. */
  city: string;
  cityHint: string | null;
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
    <>
      {customer && addresses.length > 0 ? (
        <View style={styles.saved} accessibilityLabel="Saved addresses">
          <Text style={type.label}>Your saved addresses</Text>
          {addresses.map((entry) => (
            <View key={entry.id} style={styles.savedRow}>
              <RadioCard
                title={entry.label}
                sub={savedAddressLine(entry.address, entry.city)}
                selected={savedId === entry.id}
                onPress={() => onPick(entry)}
                style={styles.grow}
                right={
                  <IconButton label={`Remove saved address ${entry.label}`} background="transparent" onPress={() => onRemove(entry)}>
                    <X size={18} color={colors.inkMuted} strokeWidth={2} />
                  </IconButton>
                }
              />
              {!entry.city ? <Text style={styles.error}>{NO_CITY_SAVED}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
      <CityPicker cities={cities} value={city} onChange={(value) => onChange('city', value)} error={errors.city} hint={cityHint} />
      <TextField
        label="Address *"
        value={form.address}
        onChangeText={(value) => onChange('address', value)}
        error={errors.address}
        placeholder="House #, street, area and a nearby landmark"
        multiline
        autoComplete="street-address"
        textContentType="fullStreetAddress"
        testID="checkout-address"
      />
      {customer && savedId === null ? (
        <>
          <Checkbox label="Save this address to my account" checked={saveThis} onChange={onSaveThis} />
          <AlertText style={styles.error}>{saveThis && full ? SAVE_LIMIT_MESSAGE : null}</AlertText>
          {saveThis && !full ? <TextField label="Name it" hint="Like Home or Office" value={label} onChangeText={onLabel} maxLength={40} /> : null}
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14, padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  soft: { color: colors.inkSoft },
  link: { ...font(800), color: colors.cobalt, textDecorationLine: 'underline' },
  saved: { gap: 8 },
  savedRow: { gap: 4 },
  grow: { flexGrow: 1 },
  error: { ...font(700), fontSize: 13, lineHeight: 18, color: colors.sale },
});
