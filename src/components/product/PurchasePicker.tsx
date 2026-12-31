// The picker's views (the website's PurchasePicker, components/ink/purchase-picker.tsx; designs 10,
// 10b and 11): the price, "Choose a size", "Buy as", "Color" with the "Colors may vary" note, the
// stock, and the Add row (stepper and Add to cart). The product screen keeps the Add row in its
// sticky bar; the options sheet in its footer.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CartIcon, CheckIcon } from '@/components/ink/icons';
import type { Purchase } from '@/components/product/usePurchase';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { Stepper } from '@/components/ui/Stepper';
import { targetSlop } from '@/components/ui/target';
import { Pill } from '@/components/ui/Tag';
import { listingPrice, listingUnitText, offerName, offersOf, unitName, unitsAvailable, stockLimitMessage } from '@/lib/client/purchase';
import { formatCurrency } from '@/lib/currency';
import { lineTotal, sumMoney } from '@/lib/money';
import { font } from '@/theme/fonts';
import { type } from '@/theme/type';
import { useTextScale } from '@/theme/textScale';
import { colors, space } from '@/theme/tokens';

export const COLOR_DISCLAIMER =
  'Please note: Product colors may vary slightly from the images due to lighting, photography, and screen display conditions. In some cases, a color may also be unavailable and an alternative color may be provided, subject to availability.';

type Layout = 'page' | 'sheet';

/** A size or a way to buy (the website's SizeOption; screen.css .option): pressed is navy-rimmed butter. */
function OptionCard({
  name,
  code,
  price,
  originalPrice,
  hasDiscount,
  inStock,
  selected,
  onPress,
  lines,
}: {
  name: string;
  code?: string;
  price: number;
  originalPrice?: number;
  hasDiscount?: boolean;
  inStock: boolean;
  selected: boolean;
  onPress: () => void;
  lines?: string[];
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!inStock}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: !inStock }}
      accessibilityLabel={[name, code, inStock ? null : 'Out of stock', formatCurrency(price), ...(lines ?? [])].filter(Boolean).join(', ')}
      style={[styles.option, selected && styles.optionOn, !inStock && styles.optionOff]}
    >
      <Text style={styles.optionName}>{name}</Text>
      {code || !inStock ? <Text style={[type.small, styles.muted]}>{inStock ? code : code ? `${code} · Out of stock` : 'Out of stock'}</Text> : null}
      <View style={styles.priceRow}>
        <Text style={[styles.optionPrice, hasDiscount && styles.cobalt]}>{formatCurrency(price)}</Text>
        {hasDiscount && originalPrice != null ? <Text style={[type.small, styles.strike]}>{formatCurrency(originalPrice)}</Text> : null}
      </View>
      {lines?.map((line) => (
        <Text key={line} style={[type.small, styles.muted]}>
          {line}
        </Text>
      ))}
    </Pressable>
  );
}

function Heading({ children, value }: { children: string; value?: string | null }) {
  return (
    <Text style={styles.heading} accessibilityRole="header">
      {children}
      {value ? <Text style={styles.headingValue}>: {value}</Text> : null}
    </Text>
  );
}

/** The price, the choices, the stock and what the quantity comes to. */
export function PickerChoices({ purchase, layout = 'page' }: { purchase: Purchase; layout?: Layout }) {
  const { columns } = useTextScale();
  const { product, variants, variant, offer, color, quantity, inCart, inCartPieces, canAdd, stock } = purchase;
  const page = layout === 'page';
  const productColors = product.colors ?? [];
  const sized = variants.length > 0 && variants[0].sizeId !== null;
  const from = listingPrice(product);
  const disclaimer = product.colorDisclaimer === true && productColors.length > 0;
  return (
    <View style={[styles.box, page ? styles.pageGap : styles.sheetGap]}>
      {!offer && variants.length > 0 ? (
        <View style={styles.priceRow}>
          {from.from ? <Text style={[type.body, styles.muted]}>From</Text> : null}
          <Text style={page ? type.priceLarge : styles.sheetPrice}>{formatCurrency(from.price)}</Text>
          {from.packOf || from.bulkMin ? <Text style={[type.body, styles.muted]}>{listingUnitText(from).trim()}</Text> : null}
        </View>
      ) : null}
      {offer ? (
        <View style={styles.tight}>
          <View style={styles.priceRow}>
            <Text style={page ? type.priceLarge : styles.sheetPrice} testID="picker-price">
              {formatCurrency(offer.price)}
            </Text>
            {offer.hasDiscount ? <Text style={[page ? type.body : type.small, styles.strike]}>{formatCurrency(offer.originalPrice)}</Text> : null}
          </View>
          {offer.hasDiscount ? <Text style={styles.save}>Save {formatCurrency(sumMoney([offer.originalPrice, -offer.price]))}</Text> : null}
          {offer.unit !== 'single' || variant?.pack ? (
            <Text style={[type.body, styles.muted]}>
              {offer.unit === 'pack'
                ? `Pack of ${offer.pieces} pieces · ${formatCurrency(offer.price / offer.pieces)} per piece`
                : offer.unit === 'bulk'
                  ? `Bulk price per piece, for ${offer.minQuantity} pieces or more`
                  : 'Per piece'}
            </Text>
          ) : null}
        </View>
      ) : null}

      {sized ? (
        <View style={styles.group}>
          <Heading value={variant?.sizeName}>Choose a size</Heading>
          <View style={styles.grid} accessibilityLabel="Sizes">
            {variants.map((option) => {
              const shown = option.single ?? option.pack!;
              const buyable = offersOf(option).some((entry) => unitsAvailable(option, entry, 0) > 0);
              const lines = [
                shown.unit !== 'single' ? offerName(shown) : null,
                option.tracked && buyable ? `${option.stock} ${option.stock === 1 ? 'piece' : 'pieces'} in stock` : null,
                option.single && option.pack
                  ? `Single or ${option.pack.unit === 'bulk' ? `bulk (${option.pack.minQuantity}+)` : `pack of ${option.pack.pieces}`}`
                  : null,
              ].filter((line): line is string => line !== null);
              return (
                <View key={option.sizeId} style={[styles.cell, columns === 1 && styles.wholeRow]}>
                  <OptionCard
                    name={option.sizeName ?? ''}
                    price={shown.price}
                    originalPrice={shown.originalPrice}
                    hasDiscount={shown.hasDiscount}
                    inStock={buyable}
                    selected={option.sizeId === variant?.sizeId}
                    onPress={() => purchase.chooseSize(option)}
                    lines={lines}
                  />
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {variant?.single && variant.pack ? (
        <View style={styles.group}>
          <Heading>Buy as</Heading>
          <View style={styles.grid} accessibilityLabel="Buy as">
            {offersOf(variant).map((entry) => (
              <View key={entry.unit} style={[styles.cell, columns === 1 && styles.wholeRow]}>
                <OptionCard
                  name={offerName(entry)}
                  code={entry.unit === 'pack' ? `${entry.pieces} pieces` : entry.unit === 'bulk' ? `${entry.minQuantity}+ pieces` : '1 piece'}
                  price={entry.price}
                  originalPrice={entry.originalPrice}
                  hasDiscount={entry.hasDiscount}
                  inStock={unitsAvailable(variant, entry, 0) >= entry.minQuantity}
                  selected={offer?.unit === entry.unit}
                  onPress={() => purchase.chooseUnit(entry.unit)}
                  lines={
                    entry.unit === 'pack' ? [`${formatCurrency(entry.price / entry.pieces)} per piece`] : entry.unit === 'bulk' ? ['per piece'] : undefined
                  }
                />
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {productColors.length > 0 ? (
        <View style={styles.group}>
          <Text style={styles.heading} accessibilityRole="header">
            Color
            <Text style={styles.headingValue}>{color ? `: ${color}` : ' (choose one)'}</Text>
          </Text>
          <View style={styles.swatches} accessibilityLabel="Colors">
            {productColors.map((option) => {
              const on = color === option.name;
              return (
                <Pressable
                  key={option.name}
                  onPress={() => purchase.chooseColor(option.name)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={option.name}
                  hitSlop={targetSlop(44)}
                  style={[styles.swatch, on && styles.swatchOn]}
                >
                  <View style={[styles.dot, { backgroundColor: option.hex }]} />
                  <Text style={[styles.swatchText, on && styles.swatchTextOn]}>{option.name}</Text>
                </Pressable>
              );
            })}
          </View>
          {!page && disclaimer ? <Text style={[type.small, styles.muted]}>{COLOR_DISCLAIMER}</Text> : null}
        </View>
      ) : null}
      {page && disclaimer ? <Notice tone="info">{COLOR_DISCLAIMER}</Notice> : null}

      <View style={styles.stockRow}>
        {!variant ? (
          <Text style={[type.body, styles.muted]}>{variants.length > 0 ? 'Choose a size to see its stock' : 'Not available right now'}</Text>
        ) : stock ? (
          <Pill label={stock} tone={canAdd || inCartPieces > 0 ? 'green' : 'rose'} />
        ) : (
          <Pill label="Available" tone="green" />
        )}
        {inCart > 0 ? (
          <Text style={[type.body, styles.soft]}>
            {inCart} {unitName(offer?.unit ?? 'single', inCart)} in your cart ·{' '}
            <Text style={styles.link} accessibilityRole="link" onPress={() => router.navigate('/cart')}>
              View cart
            </Text>
          </Text>
        ) : null}
      </View>
      {offer ? (
        <Text style={[type.body, styles.soft]}>
          {quantity} {unitName(offer.unit, quantity)}
          {offer.unit === 'pack' ? ` = ${quantity * offer.pieces} pieces` : ''} · {formatCurrency(lineTotal(offer.price, quantity))}
        </Text>
      ) : null}
      {!canAdd && variant && offer && variant.tracked ? <Text style={[type.body, styles.soft]}>{stockLimitMessage(variant, offer, inCartPieces)}</Text> : null}
    </View>
  );
}

/** The stepper and Add to cart, with the message about the last press. */
export function AddRow({ purchase, size = 'xl' }: { purchase: Purchase; size?: 'lg' | 'xl' }) {
  const { variant, offer, quantity, minToAdd, canAdd, message } = purchase;
  const { scale } = useTextScale();
  return (
    <View style={styles.addBox}>
      {message ? (
        <Notice tone="error" announceKey={message}>
          {message.text}
        </Notice>
      ) : null}
      <View style={styles.addRow}>
        <Stepper
          value={quantity}
          min={minToAdd}
          max={Number.MAX_SAFE_INTEGER}
          onChange={() => purchase.decrease()}
          onIncrease={purchase.increase}
          disabled={!variant || !canAdd}
          lessLabel={offer?.unit === 'pack' ? 'One pack less' : 'One less'}
          moreLabel={offer?.unit === 'pack' ? 'One pack more' : 'One more'}
          unit={offer ? unitName(offer.unit, quantity) : undefined}
        />
        <Button
          label={purchase.buttonLabel}
          size={size}
          style={[styles.add, { flexBasis: ADD_FRAME + ADD_WORDS * scale }]}
          disabled={!purchase.buttonEnabled}
          onPress={purchase.add}
          icon={purchase.added ? <CheckIcon size={18} color={colors.navy} /> : <CartIcon size={18} color={colors.navy} strokeWidth={2} />}
          testID="add-to-cart"
        />
      </View>
    </View>
  );
}

/** The widest words Add to cart shows ("Choose options"), in dp at the default text size. */
const ADD_WORDS = 118;
/** What stands beside them and doesn't grow with the text: the icon, its gap and the padding. */
const ADD_FRAME = 18 + 10 + 2 * space.lg;

const styles = StyleSheet.create({
  box: {},
  pageGap: { gap: 22 },
  sheetGap: { gap: 18 },
  tight: { gap: 6 },
  priceRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8, rowGap: 4 },
  sheetPrice: { ...font(900), fontSize: 24, color: colors.navy },
  muted: { color: colors.inkMuted },
  soft: { color: colors.inkSoft },
  strike: { color: colors.inkMuted, textDecorationLine: 'line-through' },
  save: { ...font(800), fontSize: 14, color: colors.cobalt },
  cobalt: { color: colors.cobalt },
  group: { gap: 10 },
  heading: { ...font(700), fontSize: 16, color: colors.navy },
  headingValue: { ...font(500), color: colors.inkSoft },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '48%', flexGrow: 1, maxWidth: '50%' },
  wholeRow: { width: '100%', maxWidth: '100%' },
  option: {
    gap: 2,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.inkMuted,
    backgroundColor: colors.surface,
    minHeight: 60,
  },
  optionOn: { borderWidth: 2, borderColor: colors.navy, backgroundColor: colors.butterSoft },
  optionOff: { opacity: 0.5 },
  optionName: { ...font(700), fontSize: 16, color: colors.navy },
  optionPrice: { ...font(800), fontSize: 17, color: colors.navy },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
    paddingVertical: 6,
    paddingLeft: 6,
    paddingRight: 16,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
  },
  swatchOn: { borderColor: colors.navy, backgroundColor: colors.navy },
  dot: { width: 32, height: 32, borderRadius: 999, borderWidth: 1, borderColor: colors.line },
  swatchText: { ...font(700), fontSize: 15, color: colors.navy },
  swatchTextOn: { color: colors.surface },
  stockRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, minHeight: 26 },
  link: { ...font(800), color: colors.cobalt, textDecorationLine: 'underline' },
  addBox: { gap: 10 },
  // Add to cart beside the stepper while the widest of its words fit there on one line, else under it:
  // by the widest, so that it never moves when they change ("Added to cart"). No flexShrink: the layout
  // engine takes the only child that grows and shrinks as 0 wide, so it would stay beside it, squeezed.
  addRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  add: { flexGrow: 1, maxWidth: '100%', paddingHorizontal: space.lg },
});
