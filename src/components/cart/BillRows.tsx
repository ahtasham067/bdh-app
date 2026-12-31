// A bill (screen.css .bill; the website's order summary): Subtotal, Delivery charges, the rounding
// adjustment only when it isn't ₨0 (lib/bill.ts: paisa are kept, only the total is rounded), and the
// Total, "+ delivery" while the shop is to confirm the charge. Every number is the server's.
import { StyleSheet, Text, View } from 'react-native';

import { lineStyles } from '@/components/ui/line';
import { formatAdjustment, ROUNDING_LABEL } from '@/lib/bill';
import { formatCurrency } from '@/lib/currency';
import { toPaisa } from '@/lib/money';
import { font } from '@/theme/fonts';
import { colors } from '@/theme/tokens';

export interface BillProps {
  subtotal: number;
  /** "₨240.12", "Free", "Choose your city", "At checkout", "To be confirmed". */
  delivery: string;
  /** A line under "Delivery charges" ("Pickup from shop"). */
  deliveryNote?: string;
  roundingAdjustment?: number | null;
  /** The total to show: the server's, or the subtotal while delivery isn't priced (with `plusDelivery`). */
  total: number;
  plusDelivery?: boolean;
  testID?: string;
}

/** "₨1,110 + delivery" or "₨1,171". */
export const totalText = (total: number, plusDelivery = false) => `${formatCurrency(total)}${plusDelivery ? ' + delivery' : ''}`;

export function BillRows({ subtotal, delivery, deliveryNote, roundingAdjustment, total, plusDelivery = false, testID }: BillProps) {
  const rounding = roundingAdjustment != null && toPaisa(roundingAdjustment) !== 0 ? roundingAdjustment : null;
  return (
    <View style={styles.bill} testID={testID}>
      <Row label="Subtotal" value={formatCurrency(subtotal)} />
      <Row label="Delivery charges" value={delivery} note={deliveryNote} />
      {rounding !== null ? <Row label={ROUNDING_LABEL} value={formatAdjustment(rounding)} /> : null}
      <View style={[lineStyles.row, styles.row, styles.totalRow]} accessible accessibilityLabel={`Total, ${totalText(total, plusDelivery)}`}>
        <Text style={styles.total}>Total</Text>
        <Text style={[styles.total, lineStyles.end]}>{totalText(total, plusDelivery)}</Text>
      </View>
    </View>
  );
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <View style={[lineStyles.row, styles.row]} accessible accessibilityLabel={`${label}${note ? `, ${note}` : ''}, ${value}`}>
      <View style={styles.labels}>
        <Text style={styles.label}>{label}</Text>
        {note ? <Text style={styles.note}>{note}</Text> : null}
      </View>
      <Text style={[styles.value, lineStyles.end]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bill: { gap: 8 },
  row: { alignItems: 'baseline' },
  labels: { flexShrink: 1 },
  label: { ...font(600), fontSize: 15, lineHeight: 20, color: colors.inkSoft },
  note: { ...font(600), fontSize: 13, lineHeight: 18, color: colors.inkMuted },
  value: { ...font(800), fontSize: 15, lineHeight: 20, color: colors.navy },
  totalRow: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10, marginTop: 2 },
  total: { ...font(900), fontSize: 18, lineHeight: 24, color: colors.navy },
});
