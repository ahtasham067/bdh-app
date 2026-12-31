// The shop's four promises (components/home/trust-row.tsx; design trustRow()): two across in one white
// box. Free delivery follows the store settings, as on the website.
import { StyleSheet, Text, View } from 'react-native';

import type { StoreSettings } from '@/api/catalog';
import { CashIcon, TagIcon, TruckIcon, WhatsAppIcon } from '@/components/ink/icons';
import { Ring } from '@/components/ui/States';
import { formatCurrency } from '@/lib/currency';
import { STORE_CONTACT } from '@/lib/store-contact';
import { font } from '@/theme/fonts';
import { useTextScale } from '@/theme/textScale';
import { colors } from '@/theme/tokens';

export function trustItems(settings: StoreSettings | undefined) {
  const freeFrom = settings?.freeDeliveryThreshold ?? 0;
  return [
    { icon: CashIcon, title: 'Cash on delivery', text: 'Pay when it arrives' },
    { icon: TruckIcon, title: 'Home delivery', text: 'All over Pakistan, within 7 days' },
    freeFrom > 0
      ? { icon: TagIcon, title: 'Free delivery', text: `On orders of ${formatCurrency(freeFrom)} or more` }
      : { icon: TagIcon, title: 'Fair prices', text: 'Discounts on everyday items' },
    { icon: WhatsAppIcon, title: 'Order on WhatsApp', text: STORE_CONTACT.phoneDisplay },
  ];
}

export function TrustRow({ settings }: { settings: StoreSettings | undefined }) {
  const items = trustItems(settings);
  const { columns } = useTextScale();
  const rows = columns === 2 ? [items.slice(0, 2), items.slice(2, 4)] : items.map((item) => [item]);
  return (
    <View style={styles.box}>
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map(({ icon: Icon, title, text }) => (
            <View key={title} style={styles.item}>
              <Ring size={36}>
                <Icon size={20} />
              </Ring>
              <View style={styles.texts}>
                <Text style={styles.title}>{title}</Text>
                <Text style={styles.text}>{text}</Text>
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.surface, borderRadius: 24, overflow: 'hidden' },
  row: { flexDirection: 'row' },
  item: {
    flex: 1,
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'flex-start',
    borderWidth: 0.5,
    borderColor: colors.line,
  },
  texts: { flex: 1 },
  title: { ...font(700), fontSize: 14, lineHeight: 18, color: colors.navy },
  text: { ...font(600), fontSize: 12, lineHeight: 16, color: colors.inkMuted },
});
