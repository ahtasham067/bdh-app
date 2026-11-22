// A card's price (the website's product card; design kit card()): "From" when there are dearer ways in,
// the price (navy, as the design draws it), the struck-out old price, the unit ("/ pack of 10", "each, 12 or more") and "Save ₨X".
import { StyleSheet, Text, View } from 'react-native';

import { formatCurrency } from '@/lib/currency';
import { listingPrice, listingUnitText, type ProductJson } from '@/lib/client/purchase';
import { font } from '@/theme/fonts';
import { type } from '@/theme/type';
import { colors } from '@/theme/tokens';

/** "₨20", "From ₨45", "₨170 / pack of 10" (search-autocomplete.tsx priceLabel). */
export function priceLabel(product: ProductJson & { priceRange?: string | null }): string {
  const display = listingPrice(product);
  return `${display.from ? 'From ' : ''}${formatCurrency(display.price)}${listingUnitText(display)}`;
}

export function cardPrice(product: ProductJson & { priceRange?: string | null }) {
  const display = listingPrice(product);
  const onSale = display.originalPrice !== null && display.originalPrice > display.price;
  return {
    display,
    onSale,
    percentOff: onSale ? Math.round((1 - display.price / display.originalPrice!) * 100) : 0,
    savings: onSale ? formatCurrency(display.originalPrice! - display.price) : '',
  };
}

export function ProductPrice({ product, showSave = true }: { product: ProductJson & { priceRange?: string | null }; showSave?: boolean }) {
  const { display, onSale, savings } = cardPrice(product);
  const unit = listingUnitText(display).trim();
  return (
    <View>
      <View style={styles.row}>
        {display.from ? <Text style={styles.small}>From</Text> : null}
        <Text style={type.price}>{formatCurrency(display.price)}</Text>
        {onSale ? <Text style={[styles.small, styles.strike]}>{formatCurrency(display.originalPrice!)}</Text> : null}
        {unit ? <Text style={styles.small}>{unit}</Text> : null}
      </View>
      {onSale && showSave ? <Text style={styles.save}>Save {savings}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 6 },
  small: { ...font(600), fontSize: 13, lineHeight: 18, color: colors.inkMuted },
  strike: { textDecorationLine: 'line-through' },
  save: { ...font(800), fontSize: 12, lineHeight: 16, color: colors.cobalt },
});
