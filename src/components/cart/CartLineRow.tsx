// A cart line (design cartLine(); the website's cart page): the picture saved with the line (72 pt; the
// drawing when there is none or it fails), the name and choices, the unit price, the bin, the quantity
// stepper (a bulk line never below its minimum, never above what can still be had) and the line total;
// under it the server's problem with the line, or why the quantity couldn't change.
import CircleAlert from 'lucide-react-native/icons/circle-exclamation-point';
import Trash2 from 'lucide-react-native/icons/trash';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAnnouncement } from '@/a11y/useAnnouncement';
import type { QuotedLine } from '@/api/checkout';
import { lineDetails, lineTitle, type CartLine } from '@/cart/cart';
import { ProductImage } from '@/components/product/ProductImage';
import { IconButton } from '@/components/ui/IconButton';
import { Stepper } from '@/components/ui/Stepper';
import { lineStyles } from '@/components/ui/line';
import { unitName } from '@/lib/client/purchase';
import { formatCurrency } from '@/lib/currency';
import { lineTotal } from '@/lib/money';
import { font } from '@/theme/fonts';
import { colors, shadowCard } from '@/theme/tokens';
import { useTextScale } from '@/theme/textScale';
import { type } from '@/theme/type';

/** The fewest units a line may have: the bulk minimum for a bulk line (the server's, else the one saved), else 1. */
export const minimumOf = (line: CartLine, quoted?: QuotedLine) => (line.purchase === 'bulk' ? (quoted?.minQuantity ?? Number(line.bulkMin)) || 1 : 1);

/** The server's problems with a line, without a price change the cart has already taken. */
export const problemsOf = (quoted?: QuotedLine) => quoted?.problems.filter((problem) => !(quoted.priceChanged && problem.startsWith('The price of'))) ?? [];

export function CartLineRow({
  line,
  quoted,
  index,
  message,
  messageKey,
  quoting = false,
  onQuantity,
  onRemove,
  draft,
  onDraft,
  onCommit,
}: {
  line: CartLine;
  quoted?: QuotedLine;
  index: number;
  /** Why the last quantity change didn't go through, and that change's number: each is said, the same words again too. */
  message?: string;
  messageKey?: number;
  /** The quote is being fetched again: its problems vanish meanwhile, and aren't said again if they come back the same. */
  quoting?: boolean;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
  /** The quantity being typed (null: none), and its field's handlers. */
  draft: string | null;
  onDraft: (text: string) => void;
  onCommit: () => void;
}) {
  const { columns } = useTextScale();
  const title = lineTitle(line);
  const details = lineDetails(line);
  const pack = line.purchase === 'pack';
  const least = minimumOf(line, quoted);
  const price = quoted?.unitPrice ?? Number(line.price ?? 0);
  const original = quoted?.originalPrice ?? Number(line.originalPrice ?? line.price ?? 0);
  const discounted = original > price && price > 0;
  const available = quoted?.available ?? null;
  const problems = problemsOf(quoted);
  const per = pack ? `per pack of ${line.packSize}` : line.purchase === 'bulk' ? `each, bulk (${least} or more)` : 'each';
  const shown = problems.length > 0 ? problems : message ? [message] : [];
  // The server's problems are said when they change; a refusal of the customer's own change, each time.
  const spoken = shown.join(' ') || null;
  useAnnouncement(spoken, { hold: quoting, key: problems.length > 0 ? spoken : `${spoken}#${messageKey ?? ''}` });
  return (
    <View style={[styles.card, problems.length > 0 && styles.attention]} testID={`cart-line-${index}`}>
      <View style={styles.top}>
        <ProductImage
          name={line.name ?? title}
          image={line.image}
          index={index}
          points={72}
          iconSize={34}
          style={[styles.cover, columns === 1 && styles.coverSmall]}
        />
        <View style={styles.grow}>
          {/* The name opens the product's page, as on the website (/products/{product_id}). */}
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={line.name ?? title}
            onPress={() => router.push(`/products/${line.product_id}`)}
            hitSlop={{ top: 12, bottom: 12 }}
            style={styles.nameLink}
          >
            <Text style={type.name}>{line.name}</Text>
          </Pressable>
          {details.length > 0 ? <Text style={[type.small, styles.muted]}>{details.join(' · ')}</Text> : null}
          <Text style={[type.small, styles.soft]}>
            <Text style={discounted ? styles.sale : undefined}>{formatCurrency(price)}</Text>
            {discounted ? <Text style={styles.strike}> {formatCurrency(original)}</Text> : null} {per}
          </Text>
          {pack && line.packSize ? (
            <Text style={[type.small, styles.muted]}>
              {line.quantity} {unitName('pack', line.quantity)} = {line.quantity * Number(line.packSize)} pieces
            </Text>
          ) : null}
        </View>
        <IconButton label={`Remove ${title}`} background="transparent" onPress={onRemove}>
          <Trash2 size={20} color={colors.sale} strokeWidth={1.8} />
        </IconButton>
      </View>
      <View style={lineStyles.row}>
        <Stepper
          value={line.quantity}
          min={least}
          max={available ?? Number.MAX_SAFE_INTEGER}
          unit={unitName(pack ? 'pack' : 'single', line.quantity)}
          lessLabel={`One less ${title}`}
          moreLabel={`One more ${title}`}
          onChange={onQuantity}
          input={{ label: `Quantity of ${title}`, text: draft ?? String(line.quantity), onChangeText: onDraft, onCommit }}
        />
        <Text style={[type.price, lineStyles.end]} accessibilityLabel={`Line total ${formatCurrency(lineTotal(price, line.quantity))}`}>
          {formatCurrency(lineTotal(price, line.quantity))}
        </Text>
      </View>
      {available !== null && available > 0 && line.quantity >= available && shown.length === 0 ? (
        <Text style={[type.small, styles.muted]}>
          That&apos;s all we have: {available} {unitName(pack ? 'pack' : 'single', available)} in stock.
        </Text>
      ) : null}
      {shown.length > 0 ? (
        <View style={styles.problem} accessible accessibilityRole="alert">
          <CircleAlert size={16} color={colors.sale} strokeWidth={2} />
          <Text style={styles.problemText}>{shown.join(' ')}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10, padding: 12, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.surface, ...shadowCard },
  attention: { borderColor: colors.tintRoseLine },
  top: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  cover: { width: 72, height: 72, borderRadius: 16 },
  // On a narrow phone with large text the words need the room.
  coverSmall: { width: 48, height: 48 },
  grow: { flex: 1, gap: 2 },
  nameLink: { minHeight: 24, minWidth: 48, justifyContent: 'center', alignSelf: 'flex-start' },
  muted: { color: colors.inkMuted },
  soft: { color: colors.inkSoft },
  sale: { ...font(800), color: colors.cobalt },
  strike: { color: colors.inkMuted, textDecorationLine: 'line-through' },
  problem: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  problemText: { flex: 1, ...font(700), fontSize: 13, lineHeight: 18, color: colors.sale },
});
