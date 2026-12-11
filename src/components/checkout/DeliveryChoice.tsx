// "Delivery or pickup *" (the website's delivery-type-picker.tsx and checkout, courier delivery): Delivery
// by courier to a city of the list and the address (a customer's saved addresses first), its charge
// once the server knows it; or Pickup from shop, free, with the outlet, its Google Maps link, the hours
// and the note. With no cities on the list (or none could be loaded) Delivery is off and Pickup chosen.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { PickupOutlet } from '@/api/checkout';
import { RadioDot } from '@/components/ui/Choice';
import { CITY_MESSAGES } from '@/lib/delivery-cities';
import { NORMAL_DELIVERY_NOTE, PICKUP_NOTE, PICKUP_OUTLET, pickupAddress, type DeliveryType } from '@/lib/delivery-type';
import { outletLine } from '@/lib/store-contact';
import { DEFAULT_STORE_HOURS, hoursRows, type StoreHours } from '@/lib/store-hours';
import { openExternal } from '@/navigation/links';
import { font } from '@/theme/fonts';
import { colors, shadowCard } from '@/theme/tokens';
import { type } from '@/theme/type';

export const DELIVERY_OR_PICKUP = "Delivery charges depend on your city and your parcel's weight. Pickup from Outlet 1 is free.";
export const DELIVERY_NOTE = `To your address anywhere in Pakistan, by courier. ${NORMAL_DELIVERY_NOTE}.`;
export const PICKUP_CHOICE_NOTE = 'Collect it from Outlet 1, Urdu Bazar, Sahiwal. No delivery charge.';

/** The pickup outlet, its address, map link, hours and note (settings `pickup`, else the website's own). */
export function PickupDetails({ pickup, hours }: { pickup?: PickupOutlet; hours?: StoreHours | null }) {
  const name = pickup ? `${pickup.name}, ${pickup.area}` : outletLine(PICKUP_OUTLET);
  const address = pickup?.address ?? pickupAddress();
  const mapsUrl = pickup?.mapsUrl ?? PICKUP_OUTLET.mapsUrl;
  return (
    <View style={styles.pickup} testID="pickup-details">
      <Text style={[type.label, styles.bold]}>{name}</Text>
      <Text style={[type.small, styles.soft]}>{address}</Text>
      <Text style={styles.link} accessibilityRole="link" onPress={() => openExternal(mapsUrl)}>
        Open in Google Maps
      </Text>
      {hoursRows(hours ?? DEFAULT_STORE_HOURS).map((row) => (
        <View key={row.label} style={styles.hourRow}>
          <Text style={[type.small, styles.soft]}>{row.label}</Text>
          <Text style={[type.small, styles.bold]}>{row.value}</Text>
        </View>
      ))}
      <Text style={[type.small, styles.soft]}>{pickup?.note ?? PICKUP_NOTE}</Text>
    </View>
  );
}

function Option({
  title,
  price,
  note,
  selected,
  disabled = false,
  onPress,
  children,
}: {
  title: string;
  price: string | null;
  note: ReactNode;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  children?: ReactNode;
}) {
  return (
    <View style={[styles.option, selected && styles.optionOn, disabled && styles.optionOff]}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected, disabled }}
        accessibilityLabel={[title, price].filter(Boolean).join(', ')}
        style={styles.press}
      >
        <View style={styles.row}>
          <RadioDot on={selected} />
          <Text style={[type.label, styles.grow]}>{title}</Text>
          {price ? <Text style={type.label}>{price}</Text> : null}
        </View>
        {typeof note === 'string' ? <Text style={[type.small, styles.muted]}>{note}</Text> : note}
      </Pressable>
      {selected && children ? <View style={styles.inner}>{children}</View> : null}
    </View>
  );
}

export function DeliveryChoice({
  value,
  onChange,
  deliveryAvailable,
  deliveryPrice,
  pickup,
  hours,
  children,
}: {
  value: DeliveryType;
  onChange: (type: DeliveryType) => void;
  /** False: no cities (or they couldn't be loaded): pickup only. */
  deliveryAvailable: boolean;
  /** "₨240.12" or "Free" once the server has priced it; null before. */
  deliveryPrice: string | null;
  pickup?: PickupOutlet;
  hours?: StoreHours | null;
  /** Under Delivery: the saved addresses, the city and the address. */
  children: ReactNode;
}) {
  return (
    <View style={styles.card} testID="delivery-choice">
      <Text style={type.cardTitle} accessibilityRole="header">
        Delivery or pickup <Text style={styles.star}>*</Text>
      </Text>
      <Text style={[type.small, styles.soft]}>{DELIVERY_OR_PICKUP}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel="Delivery or pickup" style={styles.options}>
        <Option
          title="Delivery"
          price={deliveryAvailable ? deliveryPrice : null}
          note={
            deliveryAvailable ? (
              DELIVERY_NOTE
            ) : (
              <Text style={styles.unavailable} accessibilityRole="text" testID="delivery-unavailable">
                {CITY_MESSAGES.unavailable}
              </Text>
            )
          }
          selected={value === 'delivery'}
          disabled={!deliveryAvailable}
          onPress={() => onChange('delivery')}
        >
          {children}
        </Option>
        <Option
          title="Pickup from shop"
          price={value === 'pickup' ? 'Free' : null}
          note={PICKUP_CHOICE_NOTE}
          selected={value === 'pickup'}
          onPress={() => onChange('pickup')}
        >
          <PickupDetails pickup={pickup} hours={hours} />
        </Option>
      </View>
    </View>
  );
}

/** A saved address as the website lists it: its name, "address, city", or a line asking for the city. */
export function savedAddressLine(address: string, city: string | null): string {
  return city ? `${address}, ${city}` : address;
}

const styles = StyleSheet.create({
  card: { gap: 12, padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  star: { color: colors.sale },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
  bold: { ...font(800), color: colors.navy },
  options: { gap: 10 },
  option: { borderRadius: 18, borderWidth: 1.5, borderColor: colors.inkMuted, backgroundColor: colors.surface },
  optionOn: { borderWidth: 2, borderColor: colors.navy, backgroundColor: colors.butterSoft },
  optionOff: { opacity: 0.6 },
  press: { gap: 4, paddingVertical: 12, paddingHorizontal: 14, minHeight: 56 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  inner: { gap: 12, paddingHorizontal: 14, paddingBottom: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line },
  unavailable: { ...font(800), fontSize: 13, lineHeight: 18, color: colors.sale },
  pickup: { gap: 6, padding: 12, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  link: { ...font(800), fontSize: 14, color: colors.cobalt, textDecorationLine: 'underline' },
  hourRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
});
