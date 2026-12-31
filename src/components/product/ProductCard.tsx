// A product card (the website's InkProductCard; design kit card() and listRow()): one picture, the
// cover. A product bought one way has Add to cart: it goes straight into the cart, and the button
// becomes "− N in cart +" on its line. A product with a size, color or single / pack / bulk to choose
// says so ("Choose size", "Choose color", "Choose options") and opens the options sheet, where nothing
// is added until the choice is made. Several colors show as swatches to pick from: once one is
// picked, a product whose only choice is its color goes straight into the cart in it.
import { router } from 'expo-router';
import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { announce } from '@/a11y/announce';
import { usePressedChange } from '@/a11y/useAnnouncement';
import type { CatalogProduct } from '@/api/catalog';
import { addToCart, isSameLine, setLineQuantity, useCartLines } from '@/cart/cart';
import { CartIcon, CheckIcon } from '@/components/ink/icons';
import { ColorSwatches } from '@/components/product/ColorSwatches';
import { useOpenOptions } from '@/components/product/optionsContext';
import { cardPrice, ProductPrice } from '@/components/product/ProductPrice';
import { ProductImage } from '@/components/product/ProductImage';
import { WishlistHeart } from '@/components/product/WishlistHeart';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Tag } from '@/components/ui/Tag';
import { MIN_TARGET, targetSlop } from '@/components/ui/target';
import { brandPath } from '@/lib/brands';
import {
  cartItemFor,
  choiceLabel,
  colorOnlyChoice,
  defaultColor,
  needsChoice,
  offersOf,
  piecesInCart,
  stockLimitMessage,
  unitName,
  unitsAvailable,
  variantsOf,
} from '@/lib/client/purchase';
import { font } from '@/theme/fonts';
import { useTextScale } from '@/theme/textScale';
import { type } from '@/theme/type';
import { alpha, colors, shadowCard } from '@/theme/tokens';

/** The pastel fills cards take in turn (the website's cardFills; design kit FILLS). */
const FILLS = [colors.pinkSoft, colors.butterSoft, colors.mintSoft, colors.lilacSoft];

export type CardLayout = 'grid' | 'rail' | 'list';

export function productHref(product: Pick<CatalogProduct, 'id' | 'slug'>): `/products/${string}` {
  return `/products/${product.slug || product.id}`;
}

interface ProductCardProps {
  product: CatalogProduct;
  /** Position in its list: the fill colour and the placeholder's tint. */
  index?: number;
  layout?: CardLayout;
  /** Extra lines under the price (the wishlist's details). */
  details?: React.ReactNode;
  /** Under the action (the wishlist's Remove). */
  secondaryAction?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** What the card's button does, from the product, the color picked on the card and the cart. */
function useCardCart(product: CatalogProduct, picked: string | null) {
  const lines = useCartLines();
  const choice = needsChoice(product);
  const [variant] = variantsOf(product);
  const offer = variant ? offersOf(variant)[0] : undefined;
  const colorsOf = product.colors ?? [];
  const color = picked && colorsOf.some((option) => option.name === picked) ? picked : null;
  // The cart line the card adds to: a product bought one way (in its lone color, if any), or one whose
  // only choice is its color, once that is picked.
  const direct = !choice || (color !== null && colorOnlyChoice(product));
  const item = direct && variant && offer ? cartItemFor(product, variant, offer, choice ? color : defaultColor(product)) : null;
  const inCartUnits = lines.filter((line) => Number(line.product_id ?? line.id) === product.id).reduce((sum, line) => sum + line.quantity, 0);
  const lineUnits = item ? (lines.find((line) => isSameLine(line, item))?.quantity ?? 0) : 0;
  const inCartPieces = item && variant ? piecesInCart(lines, product.id, variant.sizeId) : 0;
  const available = item && variant && offer ? unitsAvailable(variant, offer, inCartPieces) : 0;
  const soldOut = product.inStock === false || (!choice && available === 0 && lineUnits === 0);
  return { choice, variant, offer, color, item, inCartUnits, lineUnits, inCartPieces, available, soldOut };
}

export function ProductCard({ product, index = 0, layout = 'grid', details, secondaryAction, style }: ProductCardProps) {
  const { id, name, category, image, brand } = product;
  const openOptions = useOpenOptions();
  const [picked, setPicked] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [justAdded, setJustAdded] = useState(false);
  const cart = useCardCart(product, picked);
  const { onSale, percentOff } = cardPrice(product);
  const { scale, nameLines } = useTextScale();

  useEffect(() => {
    if (!justAdded) return;
    const timer = setTimeout(() => setJustAdded(false), 2000);
    return () => clearTimeout(timer);
  }, [justAdded]);

  // What the card's count says ("2 in cart"), after its own + or − (src/a11y): added, removed and a
  // refusal are said on the press itself.
  const countLabel = cart.offer ? `${cart.lineUnits} ${cart.offer.unit === 'pack' ? `${unitName('pack', cart.lineUnits)} ` : ''}in cart` : null;
  const countPressed = usePressedChange(cart.item && cart.lineUnits > 0 ? countLabel : null);

  const open = () => router.push(productHref(product));
  const added = () => {
    setJustAdded(true);
    announce(`${name} added to your cart`);
  };
  const choose = () => openOptions({ product, index, color: cart.color, onAdded: added });

  const addOne = () => {
    if (!cart.item || !cart.variant || !cart.offer) return;
    if (cart.available < 1) {
      const refusal = stockLimitMessage(cart.variant, cart.offer, cart.inCartPieces);
      setMessage(refusal);
      announce(refusal);
      return;
    }
    setMessage('');
    if (cart.lineUnits > 0) countPressed();
    addToCart(cart.item, 1);
    if (cart.lineUnits === 0) announce(`${name} added to your cart`);
  };
  const removeOne = () => {
    if (!cart.item) return;
    setMessage('');
    if (cart.lineUnits > 1) countPressed();
    setLineQuantity(cart.item, cart.lineUnits - 1);
    if (cart.lineUnits <= 1) announce(`${name} removed from your cart`);
  };

  const opensSheet = cart.choice && !cart.item;
  const chooseLabel = opensSheet ? choiceLabel(product, { colorChosen: cart.color !== null }) : null;

  const action =
    cart.item && cart.offer && cart.lineUnits > 0 ? (
      <View style={styles.inCart}>
        <IconButton label={`One less ${name}`} background="transparent" onPress={removeOne}>
          <Minus size={18} color={colors.navy} strokeWidth={2} />
        </IconButton>
        <Text style={styles.inCartLabel}>{countLabel}</Text>
        <IconButton label={`One more ${name}`} background="transparent" onPress={addOne}>
          <Plus size={18} color={colors.navy} strokeWidth={2} />
        </IconButton>
      </View>
    ) : (
      <Button
        label={cart.soldOut ? 'Out of stock' : justAdded ? 'Added to cart' : (chooseLabel ?? 'Add to cart')}
        accessibilityLabel={
          cart.soldOut
            ? `Out of stock: ${name}`
            : chooseLabel
              ? `${chooseLabel} for ${name}`
              : cart.choice && cart.color
                ? `Add ${name} in ${cart.color} to cart`
                : `Add ${name} to cart`
        }
        size="sm"
        block={layout !== 'list'}
        disabled={cart.soldOut}
        onPress={opensSheet ? choose : addOne}
        icon={cart.soldOut || chooseLabel ? undefined : justAdded ? <CheckIcon size={17} strokeWidth={2} /> : <CartIcon size={17} strokeWidth={2} />}
        style={layout === 'list' ? undefined : styles.button}
        testID={`card-action-${id}`}
      />
    );

  const swatches =
    (product.colors?.length ?? 0) > 1 ? (
      <ColorSwatches
        name={name}
        colors={product.colors!}
        value={cart.color}
        onChange={(next) => {
          setPicked(next);
          setMessage('');
        }}
        onMore={choose}
        disabled={cart.soldOut}
      />
    ) : null;

  // "PENS · DOLLAR": the brand is a link inside the line (an inline link takes the line's height).
  const meta = (
    <Text style={layout === 'list' ? styles.metaList : type.caps} numberOfLines={nameLines && 1}>
      {category || 'General'}
      {brand ? (
        <>
          {' · '}
          <Text style={styles.brand} onPress={() => router.push(brandPath(brand.slug) as `/brands/${string}`)} accessibilityRole="link">
            {brand.name}
          </Text>
        </>
      ) : null}
    </Text>
  );

  const showInCartTag = !cart.soldOut && cart.choice && cart.inCartUnits > 0;
  const alert = message ? (
    <Text style={styles.alert} accessibilityRole="alert">
      {message}
    </Text>
  ) : null;

  if (layout === 'list') {
    // In large text the words take the card's whole width, under the picture.
    const stacked = nameLines === undefined;
    return (
      <View style={[styles.row, stacked && styles.rowStacked, style]} testID={`product-row-${id}`}>
        <View style={stacked && styles.rowPicture}>
          <Pressable onPress={open} accessibilityRole="link" accessibilityLabel={name} style={styles.wellLink}>
            <ProductImage
              name={name}
              category={category}
              image={image}
              index={index}
              points={96}
              iconSize={40}
              style={styles.rowWell}
              priority={index < 4}
              testID={`card-image-${id}`}
            >
              {onSale ? <Tag label={`-${percentOff}%`} style={[styles.rowDisc, stacked && styles.rowDiscLow]} /> : null}
              {cart.soldOut ? <SoldOutVeil /> : null}
            </ProductImage>
          </Pressable>
          <WishlistHeart product={{ id, name, slug: product.slug, image }} style={styles.rowHeart} />
        </View>
        <View style={styles.rowBody}>
          {meta}
          {showInCartTag ? <Tag label={`${cart.inCartUnits} in cart`} tone="navy" /> : null}
          <Pressable onPress={open} accessibilityRole="link" hitSlop={targetSlop(NAME_LINE)} style={styles.rowName}>
            <Text style={type.name} numberOfLines={nameLines}>
              {name}
            </Text>
          </Pressable>
          {swatches}
          <ProductPrice product={product} />
          {details}
          <View style={styles.rowAction}>{action}</View>
          {alert}
          {secondaryAction}
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: FILLS[index % FILLS.length] },
        layout === 'rail' && [styles.rail, { width: RAIL_WIDTH * Math.min(scale, 1.5) }],
        style,
      ]}
      testID={`product-card-${id}`}
    >
      <Pressable onPress={open} accessibilityRole="link" accessibilityLabel={name} style={styles.wellBox}>
        <ProductImage
          name={name}
          category={category}
          image={image}
          index={index}
          points={layout === 'rail' ? 144 : 158}
          iconSize={layout === 'rail' ? 44 : 52}
          style={styles.well}
          priority={index < 4}
          testID={`card-image-${id}`}
        >
          {showInCartTag ? <Tag label={`${cart.inCartUnits} in cart`} tone="navy" style={styles.inCartTag} /> : null}
          {cart.soldOut ? <SoldOutVeil /> : null}
        </ProductImage>
      </Pressable>
      {onSale ? <Tag label={`-${percentOff}%`} style={styles.disc} /> : null}
      <WishlistHeart product={{ id, name, slug: product.slug, image }} style={styles.heart} />
      <View style={styles.body}>
        {meta}
        <Pressable onPress={open} accessibilityRole="link" hitSlop={targetSlop(CARD_NAME)} style={styles.name}>
          <Text style={type.name} numberOfLines={nameLines}>
            {name}
          </Text>
        </Pressable>
        {swatches}
        <View style={styles.bottom}>
          <ProductPrice product={product} />
          {details}
          {action}
          {alert}
          {secondaryAction}
        </View>
      </View>
    </View>
  );
}

function SoldOutVeil() {
  return (
    <View style={styles.veil}>
      <Tag label="Out of stock" tone="navy" />
    </View>
  );
}

const CARD_NAME = 40;
/** A card in a row that scrolls sideways; wider in large text, still with the next one in view. */
const RAIL_WIDTH = 160;
const NAME_LINE = type.name.lineHeight ?? 20;

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: 22, overflow: 'hidden', ...shadowCard },
  rail: { flex: 0 },
  wellBox: { marginTop: 8, marginHorizontal: 8, minHeight: MIN_TARGET, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface },
  wellLink: { minHeight: MIN_TARGET },
  well: { aspectRatio: 5 / 4, width: '100%' },
  disc: { position: 'absolute', top: 16, left: 16 },
  heart: { position: 'absolute', top: 10, right: 10 },
  inCartTag: { position: 'absolute', left: 8, bottom: 8 },
  veil: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: alpha(colors.skySoft, 0.6),
  },
  body: { flex: 1, padding: 10, gap: 4 },
  metaList: { ...font(600), fontSize: 13, lineHeight: 18, color: colors.inkMuted },
  brand: { color: colors.inkSoft, ...font(800) },
  // Two lines' room on a card; a row's name is at least one line. Taps reach 48 with a hitSlop.
  name: { minHeight: CARD_NAME },
  rowName: { minHeight: NAME_LINE },
  bottom: { marginTop: 'auto', gap: 6, paddingTop: 2 },
  button: { marginTop: 6 },
  inCart: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.navy,
    backgroundColor: colors.surface,
  },
  inCartLabel: { ...font(800), fontSize: 13, color: colors.navy, flexShrink: 1, textAlign: 'center' },
  alert: { ...font(700), fontSize: 13, lineHeight: 18, color: colors.sale },
  row: { flexDirection: 'row', gap: 12, backgroundColor: colors.surface, borderRadius: 22, padding: 12, ...shadowCard },
  rowWell: { width: 96, height: 96, borderRadius: 16 },
  rowDisc: { position: 'absolute', top: 6, left: 6 },
  // In large text it is as wide as the picture: under the heart, not behind it.
  rowDiscLow: { top: undefined, bottom: 6 },
  rowHeart: { position: 'absolute', top: -6, right: -6 },
  rowStacked: { flexDirection: 'column' },
  rowPicture: { alignSelf: 'flex-start' },
  rowBody: { flex: 1, gap: 4 },
  rowAction: { alignSelf: 'flex-start', marginTop: 2 },
});
