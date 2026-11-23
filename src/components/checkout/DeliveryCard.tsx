// "Delivery" (designs 13, 16, 17, 18; the website's delivery-option-picker.tsx and delivery-slots.tsx):
// Normal delivery (within 7 days) or, when the shop offers it, Urgent delivery in the city at a time
// the customer picks, each with its charge; urgent is off outside the delivery area. Urgent shows the
// delivery times on offer today and the next open day, by the shop's clock (GET /api/ordering).
import { StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/ui/Chip';
import { RadioCard } from '@/components/ui/Choice';
import type { DeliveryOption } from '@/lib/delivery-options';
import type { DeliverySlot } from '@/lib/delivery-slots';
import { font } from '@/theme/fonts';
import { colors, shadowCard } from '@/theme/tokens';
import { type } from '@/theme/type';

export const URGENT_OUTSIDE = 'Urgent delivery is only available inside our delivery area. Please choose normal delivery.';
export const NO_SLOTS = 'No delivery times are open right now. Please check again later, or call or WhatsApp us to order.';
export const SLOT_REQUIRED = 'A delivery time slot is required to place your order.';

/** The slots on offer, by day ("Today", "Tomorrow"), in the server's order. */
export function slotsByDay(slots: DeliverySlot[]): { day: string; slots: DeliverySlot[] }[] {
  const days: { day: string; slots: DeliverySlot[] }[] = [];
  for (const slot of slots) {
    const last = days[days.length - 1];
    if (last && last.day === slot.dateLabel) last.slots.push(slot);
    else days.push({ day: slot.dateLabel, slots: [slot] });
  }
  return days;
}

export function DeliveryCard({
  option,
  onOption,
  urgentOffered,
  urgentBlocked,
  normalCharge,
  urgentCharge,
  fixedLine,
  slots,
  slotsLoading,
  slot,
  onSlot,
  slotError,
}: {
  option: DeliveryOption;
  onOption: (option: DeliveryOption) => void;
  urgentOffered: boolean;
  urgentBlocked: boolean;
  /** "₨61.50", "₨150", "Free"; null when not known yet. */
  normalCharge: string | null;
  urgentCharge: string | null;
  /** Fixed charge: "A fixed delivery charge of ₨150; free on orders of ₨2,000 or more." */
  fixedLine: string | null;
  slots: DeliverySlot[];
  slotsLoading: boolean;
  slot: string;
  onSlot: (id: string) => void;
  slotError: string | null;
}) {
  const urgent = option === 'urgent';
  return (
    <View style={styles.card} testID="delivery-card">
      <Text style={type.cardTitle} accessibilityRole="header">
        Delivery
      </Text>
      <RadioCard
        title="Normal delivery"
        sub={`Within 7 days${normalCharge ? ` · ${normalCharge}` : ''}`}
        selected={!urgent}
        onPress={() => onOption('normal')}
      />
      {urgentOffered ? (
        <RadioCard
          title="Urgent delivery"
          sub={`Within the city, at a delivery time you choose.${urgentCharge ? ` · ${urgentCharge}` : ''}`}
          selected={urgent}
          disabled={urgentBlocked}
          onPress={() => onOption('urgent')}
        />
      ) : null}
      {urgentOffered && urgentBlocked ? <Text style={[type.small, styles.soft]}>{URGENT_OUTSIDE}</Text> : null}
      {urgent ? (
        <View style={styles.slots}>
          <Text style={type.label}>Delivery time slot</Text>
          <Text style={[type.small, styles.muted]}>Times close as the day goes on, in the shop&apos;s time.</Text>
          {slotError ? (
            <Text style={styles.error} accessibilityRole="alert">
              {slotError}
            </Text>
          ) : null}
          {slotsLoading ? (
            <Text style={[type.small, styles.muted]}>Loading delivery times...</Text>
          ) : slots.length === 0 ? (
            <Text style={[type.small, styles.soft]}>{NO_SLOTS}</Text>
          ) : (
            slotsByDay(slots).map(({ day, slots: daySlots }) => (
              <View key={day} style={styles.day}>
                <Text style={styles.dayLabel}>{day}</Text>
                <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={`Delivery times, ${day}`}>
                  {daySlots.map((entry) => (
                    <Chip
                      key={entry.id}
                      label={entry.label}
                      selected={slot === entry.id}
                      onPress={entry.disabled ? undefined : () => onSlot(entry.id)}
                      accessibilityLabel={`${day}, ${entry.label}${entry.disabled ? ', closed' : ''}`}
                      style={entry.disabled ? styles.closed : undefined}
                    />
                  ))}
                </View>
              </View>
            ))
          )}
        </View>
      ) : null}
      {fixedLine ? <Text style={[type.small, styles.muted]}>{fixedLine}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12, padding: 16, borderRadius: 24, backgroundColor: colors.surface, ...shadowCard },
  soft: { color: colors.inkSoft },
  muted: { color: colors.inkMuted },
  slots: { gap: 8 },
  day: { gap: 6 },
  dayLabel: { ...font(800), fontSize: 13, lineHeight: 18, color: colors.inkMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  closed: { opacity: 0.5 },
  error: { ...font(700), fontSize: 13, lineHeight: 18, color: colors.sale },
});
