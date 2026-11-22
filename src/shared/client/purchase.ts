// Vendored from bdh lib/client/purchase.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// What a product can be bought as, from the product API's JSON: its variants (the product itself, or
// each active size), each sold as single pieces and/or packs at its own price. The product page, the
// listing cards and the quick-choose dialog all read products through these helpers, so they show
// the same prices and allow the same quantities. The server prices and checks every order again
// (lib/server/backend/pricing.ts); these only keep the pages honest.

import type { CartItem, CartLine } from '@/lib/client/cart';

type Decimal = number | string | null | undefined;

/** A size as the product API sends it (`include_sizes=true`). */
export interface ProductSizeJson {
  id: number;
  sizeName: string;
  sizeCode?: string | null;
  price: Decimal;
  sellingPrice?: Decimal;
  hasDiscount?: boolean;
  stock?: number | null;
  status?: string | null;
  inStock?: boolean;
  isDefault?: boolean;
  sellSingle?: boolean;
  sellPack?: boolean;
  packSize?: number | null;
  packPrice?: Decimal;
  packSellingPrice?: Decimal;
  packHasDiscount?: boolean;
  /** 'bulk' (added after the port): packSize is the minimum, packPrice the price per piece. */
  packMode?: 'bulk';
}

/** A product as the product API sends it. */
export interface ProductJson {
  id: number;
  name: string;
  slug?: string | null;
  image?: string | null;
  price: Decimal;
  sellingPrice?: Decimal;
  hasDiscount?: boolean;
  stock?: number | null;
  trackStockQuantity?: boolean;
  hasSizes?: boolean;
  inStock?: boolean;
  colors?: { name: string; hex: string }[];
  /** With colors: whether the product page notes that they may vary slightly from the photos. */
  colorDisclaimer?: boolean;
  sellSingle?: boolean;
  sellPack?: boolean;
  packSize?: number | null;
  packPrice?: Decimal;
  packSellingPrice?: Decimal;
  packHasDiscount?: boolean;
  packMode?: 'bulk';
  sizes?: ProductSizeJson[];
}

/** A single piece, a pack of `pieces`, or bulk: pieces at the bulk price from `minQuantity` up. */
export type Unit = 'single' | 'pack' | 'bulk';

/** One way to buy a variant: a piece, a pack of `pieces`, or bulk pieces. */
export interface Offer {
  unit: Unit;
  /** What one unit costs, with the discount (bulk: one piece). */
  price: number;
  /** The price before the discount; shown struck through only when `hasDiscount`. */
  originalPrice: number;
  hasDiscount: boolean;
  /** Pieces in one unit: 1 for a piece or bulk, the pack's size for a pack. */
  pieces: number;
  /** The fewest units in a line: 1, or the bulk minimum. */
  minQuantity: number;
}

export interface Variant {
  /** Null for a product without sizes. */
  sizeId: number | null;
  sizeName: string | null;
  sizeCode: string | null;
  isDefault: boolean;
  /** Pieces in stock (a pack uses `pieces` of them). */
  stock: number;
  tracked: boolean;
  single: Offer | null;
  pack: Offer | null;
}

const number = (value: Decimal) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/** An offer, with a discount only when it really lowers the price (a discount of 0 is none). */
function offer(unit: Unit, price: Decimal, originalPrice: Decimal, hasDiscount: boolean | undefined, pieces: number, minQuantity = 1): Offer {
  const now = number(price);
  const before = number(originalPrice ?? price) || now;
  const discounted = Boolean(hasDiscount) && now > 0 && before > now;
  return { unit, price: now, originalPrice: discounted ? before : now, hasDiscount: discounted, pieces, minQuantity };
}

function offers(json: {
  price: Decimal;
  sellingPrice?: Decimal;
  hasDiscount?: boolean;
  sellSingle?: boolean;
  sellPack?: boolean;
  packSize?: number | null;
  packPrice?: Decimal;
  packSellingPrice?: Decimal;
  packHasDiscount?: boolean;
  packMode?: 'bulk';
}): Pick<Variant, 'single' | 'pack'> {
  const packSize = Number(json.packSize);
  const sellsPacks = json.sellPack === true && Number.isInteger(packSize) && packSize >= 2 && number(json.packPrice) > 0;
  // Bulk takes the pack's place: pieces at its price per piece, at least `packSize` of them.
  const second = !sellsPacks
    ? null
    : json.packMode === 'bulk'
      ? offer('bulk', json.packPrice, json.packSellingPrice, json.packHasDiscount, 1, packSize)
      : offer('pack', json.packPrice, json.packSellingPrice, json.packHasDiscount, packSize);
  return {
    single: json.sellSingle === false ? null : offer('single', json.price, json.sellingPrice, json.hasDiscount, 1),
    pack: second,
  };
}

/** The product's variants: its active sizes, or the product itself when it has none. */
export function variantsOf(product: ProductJson): Variant[] {
  const tracked = product.trackStockQuantity !== false;
  const sizes = (product.sizes ?? []).filter((size) => size.status !== 'inactive');
  if (product.hasSizes && sizes.length > 0) {
    return sizes
      .map((size) => ({
        sizeId: size.id,
        sizeName: size.sizeName,
        sizeCode: size.sizeCode ?? null,
        isDefault: Boolean(size.isDefault),
        stock: Math.max(0, Number(size.stock ?? 0)),
        tracked,
        ...offers(size),
      }))
      .filter((variant) => variant.single || variant.pack);
  }
  return [
    {
      sizeId: null,
      sizeName: null,
      sizeCode: null,
      isDefault: true,
      stock: Math.max(0, Number(product.stock ?? 0)),
      tracked,
      ...offers(product),
    },
  ];
}

export const SELECT_SIZE_MESSAGE = 'Please select a size before adding this product to your cart.';
export const SELECT_COLOR_MESSAGE = 'Please select a color before adding this product to your cart.';
export const SELECT_SIZE_AND_COLOR_MESSAGE = 'Please select a size and a color before adding this product to your cart.';

/** A choice the customer has to make before the product goes into the cart. */
export type RequiredChoice = 'size' | 'color';

/** What to say when choices are missing (in the order the picker shows them: size, then color). */
export function missingChoiceMessage(missing: RequiredChoice[]): string {
  if (missing.includes('size') && missing.includes('color')) return SELECT_SIZE_AND_COLOR_MESSAGE;
  return missing.includes('color') ? SELECT_COLOR_MESSAGE : SELECT_SIZE_MESSAGE;
}

/** The product's color when it comes in just one (its first configured one; null without colors). */
export function defaultColor(product: Pick<ProductJson, 'colors'>): string | null {
  return product.colors?.[0]?.name ?? null;
}

/**
 * What a picker starts with. The customer picks the size and the color: one is chosen for them only
 * when there is just one (a product without sizes is its own single variant).
 */
export function startingChoice(product: ProductJson): { variant: Variant | undefined; color: string | null } {
  const variants = variantsOf(product);
  return { variant: variants.length === 1 ? variants[0] : undefined, color: (product.colors?.length ?? 0) === 1 ? defaultColor(product) : null };
}

/** The ways to buy a variant, single pieces first. */
export function offersOf(variant: Variant): Offer[] {
  return [variant.single, variant.pack].filter((entry): entry is Offer => entry !== null);
}

/**
 * Whether the card opens the options dialog: a size or single / pack to choose, or several colors to
 * see (a lone color goes into the cart with the product).
 */
export function needsChoice(product: ProductJson): boolean {
  if (product.hasSizes) return true;
  const variants = variantsOf(product);
  // Bulk asks for a quantity of at least its minimum: in the dialog.
  const bulk = variants.some((variant) => offersOf(variant).some((entry) => entry.unit === 'bulk'));
  return bulk || variants.length !== 1 || variants[0].sizeId !== null || (product.colors?.length ?? 0) > 1 || offersOf(variants[0]).length !== 1;
}

/**
 * The card's button for a product that needs a choice, saying what the quick-add dialog asks for:
 * "Choose size", "Choose color", or "Choose options" (several of them, or single piece or pack).
 * With the color already picked on the card (`colorChosen`), it asks only for the rest.
 */
export function choiceLabel(product: ProductJson, { colorChosen = false }: { colorChosen?: boolean } = {}): 'Choose size' | 'Choose color' | 'Choose options' {
  const variants = variantsOf(product);
  const sized = Boolean(product.hasSizes) || variants.some((variant) => variant.sizeId !== null);
  const severalColors = (product.colors?.length ?? 0) > 1 && !colorChosen;
  const units = variants.some((variant) => offersOf(variant).length > 1 || offersOf(variant).some((entry) => entry.unit === 'bulk'));
  if (sized && !severalColors) return 'Choose size';
  if (severalColors && !sized && !units) return 'Choose color';
  return 'Choose options';
}

/**
 * Whether the colors are a product's only choice (several colors; no sizes; one variant sold one
 * way): its card adds it straight to the cart once a color is picked there.
 */
export function colorOnlyChoice(product: ProductJson): boolean {
  if (product.hasSizes || (product.colors?.length ?? 0) < 2) return false;
  const variants = variantsOf(product);
  return variants.length === 1 && variants[0].sizeId === null && offersOf(variants[0]).length === 1 && offersOf(variants[0])[0].unit !== 'bulk';
}

/**
 * How many of `count` color swatches a card shows in a row of `max`, and how many a "+N" button
 * stands for: all of them when they fit, else `max - 1` and the button.
 */
export function cardSwatches(count: number, max: number): { shown: number; more: number } {
  if (count <= max) return { shown: count, more: 0 };
  const shown = Math.max(0, max - 1);
  return { shown, more: count - shown };
}

// --- Stock -----------------------------------------------------------------------------------------

const lineProductId = (line: CartLine) => (typeof line.product_id === 'number' ? line.product_id : Number.parseInt(String(line.id), 10));

/** Pieces of a variant's stock the cart already takes (every color and unit of it), leaving out `except`. */
export function piecesInCart(lines: CartLine[], productId: number, sizeId: number | null, except?: CartItem): number {
  return lines
    .filter((line) => lineProductId(line) === productId && (line.sizeId ?? null) === sizeId)
    .filter((line) => !except || !sameChoice(line, except))
    .reduce((sum, line) => sum + Math.max(0, line.quantity) * (line.purchase === 'pack' ? Number(line.packSize) || 1 : 1), 0);
}

function sameChoice(a: CartItem, b: CartItem): boolean {
  return (a.sizeId ?? null) === (b.sizeId ?? null) && (a.color ?? null) === (b.color ?? null) && (a.purchase ?? 'single') === (b.purchase ?? 'single');
}

/**
 * How many more units (pieces or packs) of an offer can be added, next to `inCartPieces` pieces the
 * cart already takes from the variant; Infinity when stock isn't tracked.
 */
export function unitsAvailable(variant: Variant, chosen: Offer, inCartPieces: number): number {
  if (!variant.tracked) return Number.POSITIVE_INFINITY;
  return Math.max(0, Math.floor((variant.stock - inCartPieces) / chosen.pieces));
}

/** "12 in stock", "1 pack in stock", "Out of stock"; null when stock isn't tracked. */
export function stockText(variant: Variant, chosen: Offer): string | null {
  if (!variant.tracked) return null;
  const units = unitsAvailable(variant, chosen, 0);
  if (chosen.unit === 'bulk' && units > 0 && units < chosen.minQuantity) return `Not enough pieces for bulk (${chosen.minQuantity} or more)`;
  if (units === 0) return chosen.unit === 'pack' && variant.stock > 0 ? 'Not enough pieces for a pack' : 'Out of stock';
  return chosen.unit === 'pack' ? `${units} ${units === 1 ? 'pack' : 'packs'} in stock` : `${units} in stock`;
}

/** "piece" / "pieces" / "pack" / "packs" */
export function unitName(unit: Unit, count: number): string {
  if (unit === 'pack') return count === 1 ? 'pack' : 'packs';
  return count === 1 ? 'piece' : 'pieces';
}

/** The message when a quantity can't be added: what's left, or why nothing is. */
export function stockLimitMessage(variant: Variant, chosen: Offer, inCartPieces: number): string {
  const units = unitsAvailable(variant, chosen, inCartPieces);
  const inCart = inCartPieces > 0 ? ' with what is already in your cart' : '';
  if (chosen.unit === 'bulk' && units > 0 && units < chosen.minQuantity) {
    return `Only ${units} ${unitName('bulk', units)} ${units === 1 ? 'is' : 'are'} available${inCart}: bulk orders start at ${chosen.minQuantity} pieces.`;
  }
  if (units > 0) return `Only ${units} ${unitName(chosen.unit, units)} ${units === 1 ? 'is' : 'are'} available${inCart}.`;
  if (chosen.unit === 'pack' && variant.stock - inCartPieces > 0) return `There are not enough pieces in stock for a pack of ${chosen.pieces}${inCart}.`;
  return inCartPieces > 0 ? 'All the stock of this item is already in your cart.' : 'This item is out of stock.';
}

// --- Display and cart ---------------------------------------------------------------------------

/** How a product card shows the price: the cheapest way in, "from" when there are dearer ones. */
export function listingPrice(product: ProductJson & { priceRange?: string | null }): {
  price: number;
  originalPrice: number | null;
  from: boolean;
  packOf: number | null;
  /** The bulk minimum, when the cheapest way in is bulk pieces. */
  bulkMin: number | null;
} {
  // Listed without its sizes: the default size's price, "from" when the sizes' prices differ.
  if (product.hasSizes && !product.sizes) {
    return { price: number(product.price), originalPrice: null, from: Boolean(product.priceRange?.includes(' - ')), packOf: null, bulkMin: null };
  }
  const all = variantsOf(product).map((variant) => variant.single ?? variant.pack).filter((entry): entry is Offer => entry !== null);
  if (all.length === 0) return { price: number(product.price), originalPrice: null, from: false, packOf: null, bulkMin: null };
  const cheapest = all.reduce((best, entry) => (entry.price < best.price ? entry : best));
  const from = all.some((entry) => entry.price !== cheapest.price || entry.unit !== cheapest.unit);
  return {
    price: cheapest.price,
    originalPrice: !from && cheapest.hasDiscount ? cheapest.originalPrice : null,
    from,
    packOf: cheapest.unit === 'pack' ? cheapest.pieces : null,
    bulkMin: cheapest.unit === 'bulk' ? cheapest.minQuantity : null,
  };
}

/** What a listed price is for: " / pack of 10", " each, 12 or more" (bulk), or "" (a piece). */
export function listingUnitText({ packOf, bulkMin }: { packOf: number | null; bulkMin?: number | null }): string {
  if (packOf) return ` / pack of ${packOf}`;
  if (bulkMin) return ` each, ${bulkMin} or more`;
  return '';
}

/** A way to buy, in words: "Single piece", "Pack of 10", "Bulk (12+)". */
export function offerName(entry: Offer): string {
  if (entry.unit === 'pack') return `Pack of ${entry.pieces}`;
  if (entry.unit === 'bulk') return `Bulk (${entry.minQuantity}+)`;
  return 'Single piece';
}

/** The cart entry for a product with its choices (the server prices it again). */
export function cartItemFor(product: ProductJson, variant: Variant, chosen: Offer, color: string | null): CartItem {
  return {
    id: product.id,
    product_id: product.id,
    name: product.name,
    image: product.image ?? undefined,
    price: chosen.price,
    originalPrice: chosen.originalPrice,
    ...(variant.sizeId !== null && { sizeId: variant.sizeId, sizeName: variant.sizeName ?? undefined, sizeCode: variant.sizeCode ?? undefined }),
    ...(color && { color }),
    ...(chosen.unit === 'pack' && { purchase: 'pack' as const, packSize: chosen.pieces }),
    ...(chosen.unit === 'bulk' && { purchase: 'bulk' as const, bulkMin: chosen.minQuantity }),
  };
}
