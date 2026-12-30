// Ported from bdh lib/client/cart.ts at d0cd952: the same lines, keys and rules, with the cart in
// MMKV (`appStore`, key `cart`) instead of localStorage, and listeners instead of window events.
// One line per product and choice (size, color, single piece, pack or bulk). Lines saved in earlier
// shapes (`size_id` / `size_name`, ids like "5-12", names like "Marker Set - Small") read in the
// current shape. The cart screen, the quote and checkout are M3; M2 adds to it and shows the count.
import { useMemo, useSyncExternalStore } from 'react';

import type { CartItem, CartLine } from '@/cart/types';
import { appStore } from '@/storage/kv';

export type { CartItem, CartLine };

const STORAGE_KEY = 'cart';
const listeners = new Set<() => void>();

function productIdOf(line: CartLine | CartItem): number {
  if (typeof line.product_id === 'number') return line.product_id;
  return typeof line.id === 'number' ? line.id : Number.parseInt(String(line.id), 10);
}

/** A line in the current shape. */
function normalize(line: CartLine): CartLine {
  const { size_id, size_name, size_code, ...rest } = line;
  const sizeId = line.sizeId ?? (typeof size_id === 'number' ? size_id : undefined);
  const sizeName = line.sizeName ?? (typeof size_name === 'string' ? size_name : undefined);
  const sizeCode = line.sizeCode ?? (typeof size_code === 'string' ? size_code : undefined);
  const productId = productIdOf(line);
  let name = line.name;
  if (name && sizeName && name.endsWith(` - ${sizeName}`)) name = name.slice(0, -(sizeName.length + 3));
  return {
    ...rest,
    id: productId,
    product_id: productId,
    ...(name !== undefined && { name }),
    ...(sizeId !== undefined && { sizeId }),
    ...(sizeName !== undefined && { sizeName }),
    ...(sizeCode !== undefined && { sizeCode }),
  };
}

function parse(text: string | undefined): CartLine[] {
  try {
    const parsed: unknown = JSON.parse(text || '[]');
    return Array.isArray(parsed) ? (parsed as CartLine[]).map(normalize) : [];
  } catch {
    return [];
  }
}

/** The stored cart as text: a cheap, stable snapshot for `useSyncExternalStore`. */
export function cartSnapshot(): string {
  return appStore.getString(STORAGE_KEY) ?? '';
}

export function readCart(): CartLine[] {
  return parse(appStore.getString(STORAGE_KEY));
}

function announce(): void {
  for (const listener of listeners) listener();
}

function writeCart(lines: CartLine[]): void {
  appStore.set(STORAGE_KEY, JSON.stringify(lines));
  announce();
}

/** Calls `listener` whenever the cart changes; returns the unsubscribe. */
export function subscribeCart(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** What makes a line: the product and the choices made for it. */
export function lineKey(line: CartLine | CartItem): string {
  const normal = normalize({ ...line, quantity: 0 });
  return [normal.product_id, normal.sizeId ?? '', normal.color ?? '', normal.purchase ?? 'single'].join('|');
}

/** Whether two lines are the same cart entry (same product, size, color, single piece or pack). */
export function isSameLine(a: CartLine | CartItem, b: CartLine | CartItem): boolean {
  return lineKey(a) === lineKey(b);
}

function isPlainLine(line: CartLine, productId: number): boolean {
  return lineKey(line) === lineKey({ id: productId });
}

/** Quantity of a product bought as single pieces, without size or color (0 when it isn't there). */
export function productQuantity(productId: number): number {
  return readCart().find((line) => isPlainLine(line, productId))?.quantity ?? 0;
}

/** Quantity of the line for `item` (0 when it isn't in the cart). */
export function lineQuantity(item: CartItem): number {
  return readCart().find((line) => isSameLine(line, item))?.quantity ?? 0;
}

function countOf(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + (Number.isFinite(line.quantity) && line.quantity > 0 ? line.quantity : 0), 0);
}

/** The number of units in the cart: what the Cart tab shows. */
export function cartItemCount(): number {
  return countOf(readCart());
}

/** Sets a line's quantity: adds it from `line` when it is new, and removes it at 0. */
export function setLineQuantity(line: CartItem, quantity: number): void {
  const lines = readCart();
  const index = lines.findIndex((existing) => isSameLine(existing, line));
  if (quantity <= 0) {
    if (index >= 0) lines.splice(index, 1);
  } else if (index >= 0) {
    lines[index] = { ...lines[index], quantity };
  } else {
    lines.push(normalize({ ...line, quantity }));
  }
  writeCart(lines);
}

/** Sets the quantity of a product bought as single pieces, without size or color. */
export function setProductQuantity(line: CartItem & { id: number }, quantity: number): void {
  setLineQuantity(line, quantity);
}

/** Adds `quantity` units: to the matching line when there is one, else as a new line. */
export function addToCart(line: CartItem, quantity: number): void {
  if (!(quantity > 0)) return;
  const existing = readCart().find((current) => isSameLine(current, line));
  setLineQuantity(line, (existing?.quantity ?? 0) + quantity);
}

/** Updates the prices of lines to what the store charges now (the cart screen, after a price change). */
export function repriceLines(updates: { line: CartItem; price: number; originalPrice: number }[]): void {
  const lines = readCart();
  let changed = false;
  for (const update of updates) {
    const index = lines.findIndex((existing) => isSameLine(existing, update.line));
    if (index < 0) continue;
    lines[index] = { ...lines[index], price: update.price, originalPrice: update.originalPrice };
    changed = true;
  }
  if (changed) writeCart(lines);
}

export function removeLine(line: CartItem): void {
  setLineQuantity(line, 0);
}

export function clearCart(): void {
  writeCart([]);
}

/**
 * Gives back lines taken out of the cart: the cart as it was before checkout, after an online order was
 * given up or its payment time ran out. Lines already back in the cart meanwhile are left alone.
 */
export function restoreCart(lines: unknown[]): void {
  const restored = lines
    .filter((line): line is CartLine => Boolean(line) && typeof line === 'object' && typeof (line as CartLine).quantity === 'number')
    .map(normalize);
  const current = readCart();
  writeCart([...current, ...restored.filter((line) => !current.some((entry) => isSameLine(entry, line)))]);
}

/** The choices of a line, for display: "Small", "Pack of 10", "Blue". */
export function lineDetails(line: CartLine): string[] {
  const details: string[] = [];
  if (line.sizeName) details.push(line.sizeName);
  if (line.purchase === 'pack' && line.packSize) details.push(`Pack of ${line.packSize}`);
  if (line.purchase === 'bulk') details.push('Bulk');
  if (line.color) details.push(line.color);
  return details;
}

/** "Pencil (Pack of 10, Blue)": the line's name with its choices, as the order records it. */
export function lineTitle(line: CartLine): string {
  const details = lineDetails(line);
  const name = line.name ?? 'Product';
  return details.length > 0 ? `${name} (${details.join(', ')})` : name;
}

/**
 * A line as the order and cart quote APIs take it: the product and the choices made for it. The
 * server prices it from the catalog; `price` (what the customer saw) only tells it whether the price
 * changed meanwhile.
 */
export function orderItem(line: CartLine) {
  return {
    id: productIdOf(line),
    product_id: productIdOf(line),
    name: lineTitle(line),
    price: line.price,
    image: line.image,
    quantity: line.quantity,
    ...(line.sizeId !== undefined && { sizeId: line.sizeId }),
    ...(line.color && { color: line.color }),
    ...(line.purchase === 'pack' && { purchase: 'pack' as const, packSize: line.packSize }),
    ...(line.purchase === 'bulk' && { purchase: 'bulk' as const }),
  };
}

// When MMKV opens late (src/storage/kv.ts), lines added meanwhile join the saved cart, as the
// website's restoreCart adds back lines that aren't there.
appStore.setMerge(STORAGE_KEY, (stored, memory) => {
  const saved = parse(stored);
  const added = parse(memory).filter((line) => !saved.some((entry) => isSameLine(entry, line)));
  return JSON.stringify([...saved, ...added]);
});
appStore.subscribe(announce);

/** Every line, re-read when the cart changes. */
export function useCartLines(): CartLine[] {
  const snapshot = useSyncExternalStore(subscribeCart, cartSnapshot, cartSnapshot);
  // The snapshot text only changes with the cart, so the parsed lines stay the same object till then.
  return useMemo(() => parse(snapshot), [snapshot]);
}

/** The units in the cart (the Cart tab's badge). */
export function useCartCount(): number {
  return countOf(useCartLines());
}
