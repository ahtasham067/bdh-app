// The size / single piece or pack / color / quantity choice of a product, with its stock (counting
// what the cart already holds) and Add to cart: a port of the website's PurchasePicker state
// (components/ink/purchase-picker.tsx) onto the device cart. The product screen and the options sheet
// both use it. The customer makes every real choice (`startingChoice`: a size or color is chosen to
// start with only when there is just one), and Add to cart stays off until each is made, its label
// saying which is missing (SCREENS_AND_FLOWS "Picker rules").
import { useEffect, useMemo, useRef, useState } from 'react';

import { announce } from '@/a11y/announce';
import { addToCart, isSameLine, useCartLines } from '@/cart/cart';
import {
  cartItemFor,
  offersOf,
  piecesInCart,
  stockLimitMessage,
  stockText,
  unitsAvailable,
  variantsOf,
  startingChoice,
  type Offer,
  type ProductJson,
  type RequiredChoice,
  type Unit,
  type Variant,
} from '@/lib/client/purchase';

/** Where a message shows: by Add to cart. */
export interface PickerMessage {
  text: string;
}

export interface Purchase {
  product: ProductJson;
  variants: Variant[];
  variant: Variant | undefined;
  offer: Offer | undefined;
  color: string | null;
  quantity: number;
  /** Pieces of the chosen variant already in the cart. */
  inCartPieces: number;
  /** Units of this exact line already in the cart. */
  inCart: number;
  minToAdd: number;
  canAdd: boolean;
  /** The choices still to make before Add to cart. */
  missing: RequiredChoice[];
  stock: string | null;
  message: PickerMessage | null;
  added: boolean;
  /** "Small, pack of 10, Blue" (the WhatsApp order). */
  summary: string;
  /** "Add to cart", "Choose size", "Out of stock", … */
  buttonLabel: string;
  buttonEnabled: boolean;
  chooseSize: (next: Variant) => void;
  chooseUnit: (next: Unit) => void;
  chooseColor: (name: string) => void;
  decrease: () => void;
  increase: () => void;
  add: () => void;
}

/** The label for the choices still to make (purchase.ts choiceLabel's words). */
export function missingLabel(missing: RequiredChoice[]): 'Choose size' | 'Choose color' | 'Choose options' {
  if (missing.length === 1 && missing[0] === 'size') return 'Choose size';
  if (missing.length === 1 && missing[0] === 'color') return 'Choose color';
  return 'Choose options';
}

export function usePurchase(product: ProductJson, { initialColor, onAdded }: { initialColor?: string | null; onAdded?: () => void } = {}): Purchase {
  const variants = useMemo(() => variantsOf(product), [product]);
  const colors = product.colors ?? [];
  const [chosen, setChosen] = useState<{ sizeId: number | null } | null>(() => {
    const { variant } = startingChoice(product);
    return variant ? { sizeId: variant.sizeId } : null;
  });
  const variant = chosen ? variants.find((candidate) => candidate.sizeId === chosen.sizeId) : undefined;
  const [unit, setUnit] = useState<Unit>(() => {
    const start = startingChoice(product).variant;
    return start && start.single === null ? (start.pack?.unit ?? 'pack') : 'single';
  });
  const offerFor = (next: Variant, wanted: Unit) => (wanted === 'single' ? next.single : next.pack);
  const offer = variant ? (offerFor(variant, unit) ?? offersOf(variant)[0]) : undefined;
  const [color, setColor] = useState<string | null>(() =>
    initialColor && colors.some((option) => option.name === initialColor) ? initialColor : startingChoice(product).color,
  );
  const [wantedQuantity, setQuantity] = useState(1);
  const [message, setMessage] = useState<PickerMessage | null>(null);
  const [added, setAdded] = useState(false);
  // The sheet closes once the item is in: a second press before it has gone adds nothing more.
  const closing = useRef(false);

  const lines = useCartLines();
  const inCartPieces = variant ? piecesInCart(lines, product.id, variant.sizeId) : 0;
  const available = variant && offer ? unitsAvailable(variant, offer, inCartPieces) : 0;
  const colorMissing = colors.length > 1 && !color;
  const item = variant && offer && !colorMissing ? cartItemFor(product, variant, offer, color) : null;
  const inCart = item ? (lines.find((line) => isSameLine(line, item))?.quantity ?? 0) : 0;
  // Bulk lines hold at least the bulk minimum: the first add brings the line up to it.
  const minToAdd = offer?.unit === 'bulk' ? Math.max(1, offer.minQuantity - inCart) : 1;

  // The quantity starts at what can be added first, and never goes past what can still be added.
  const quantity = wantedQuantity < minToAdd ? minToAdd : available >= minToAdd && wantedQuantity > available ? Math.max(minToAdd, available) : wantedQuantity;

  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(false), 2000);
    return () => clearTimeout(timer);
  }, [added]);

  const missing: RequiredChoice[] = [];
  if (variants.length > 0 && !variant) missing.push('size');
  if (colorMissing) missing.push('color');
  const canAdd = available >= minToAdd;

  const chooseSize = (next: Variant) => {
    setChosen({ sizeId: next.sizeId });
    // Keep the unit when the size sells it; a quantity of one unit isn't one of another.
    const kept = offerFor(next, unit);
    if (!kept) setUnit(next.single ? 'single' : (next.pack?.unit ?? 'pack'));
    setQuantity((kept ?? next.single ?? next.pack)?.minQuantity ?? 1);
    setMessage(null);
  };
  const chooseUnit = (next: Unit) => {
    if (next !== unit) setQuantity((variant && offerFor(variant, next)?.minQuantity) || 1);
    setUnit(next);
    setMessage(null);
  };
  const chooseColor = (name: string) => {
    setColor(name);
    setMessage(null);
  };
  const decrease = () => {
    setMessage(null);
    setQuantity(Math.max(minToAdd, quantity - 1));
  };
  const increase = () => {
    if (!variant || !offer) return;
    if (quantity + 1 > available) {
      setMessage({ text: stockLimitMessage(variant, offer, inCartPieces) });
      return;
    }
    setMessage(null);
    setQuantity(quantity + 1);
  };
  const add = () => {
    if (closing.current || !variant || !offer || !item) return;
    if (quantity > available || quantity < minToAdd) {
      setMessage({ text: stockLimitMessage(variant, offer, inCartPieces) });
      return;
    }
    setMessage(null);
    addToCart(item, quantity);
    setQuantity(1);
    setAdded(true);
    if (onAdded) {
      // From a card's options sheet: the card says it (onAdded), as the sheet starts to close.
      closing.current = true;
      onAdded();
    } else announce(`${product.name} added to your cart`);
  };

  const summary = [variant?.sizeName, offer?.unit === 'pack' ? `pack of ${offer.pieces}` : offer?.unit === 'bulk' ? 'bulk' : null, color]
    .filter(Boolean)
    .join(', ');
  const buttonLabel = added
    ? 'Added to cart'
    : variants.length === 0
      ? 'Out of stock'
      : missing.length > 0
        ? missingLabel(missing)
        : canAdd
          ? 'Add to cart'
          : inCartPieces > 0
            ? 'All in your cart'
            : 'Out of stock';

  return {
    product,
    variants,
    variant,
    offer,
    color,
    quantity,
    inCartPieces,
    inCart,
    minToAdd,
    canAdd,
    missing,
    stock: variant && offer ? stockText(variant, offer) : variants.length === 0 ? 'Out of stock' : null,
    message,
    added,
    summary,
    buttonLabel,
    buttonEnabled: missing.length === 0 && variants.length > 0 && canAdd && !added,
    chooseSize,
    chooseUnit,
    chooseColor,
    decrease,
    increase,
    add,
  };
}
