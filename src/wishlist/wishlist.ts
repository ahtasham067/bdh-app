// Ported from bdh lib/client/wishlist.ts at d0cd952: the same entries, limit and messages, kept in
// MMKV (`appStore`, key `wishlist`) instead of localStorage, with listeners instead of window events.
// The products a customer saved for later, newest first, one entry per product. No price is kept:
// the wishlist screen shows each product as the API lists it now. The name, slug and image are kept
// only to name a product that has since been deleted or hidden.
import { useMemo, useSyncExternalStore } from 'react';

import { offersOf, variantsOf, type ProductJson } from '@/lib/client/purchase';
import { appStore } from '@/storage/kv';

export interface WishlistEntry {
  productId: number;
  name: string;
  slug?: string;
  image?: string;
  /** When it was saved (ISO). */
  addedAt: string;
}

/** What is saved of a product. */
export type WishlistProduct = Pick<ProductJson, 'id' | 'name' | 'slug' | 'image'>;

const STORAGE_KEY = 'wishlist';

/** At most this many products; the API lists them in one request. */
export const WISHLIST_LIMIT = 100;

export const WISHLIST_FULL_MESSAGE = `Your wishlist is full (${WISHLIST_LIMIT} items). Remove some to save more.`;

const listeners = new Set<() => void>();

/** An entry as stored, or null when it isn't one. */
function entryOf(value: unknown): WishlistEntry | null {
  if (value === null || typeof value !== 'object') return null;
  const { productId, name, slug, image, addedAt } = value as Record<string, unknown>;
  if (typeof productId !== 'number' || !Number.isInteger(productId) || productId <= 0) return null;
  return {
    productId,
    name: typeof name === 'string' && name.trim() ? name : 'Product',
    ...(typeof slug === 'string' && slug && { slug }),
    ...(typeof image === 'string' && image && { image }),
    addedAt: typeof addedAt === 'string' ? addedAt : '',
  };
}

function parse(text: string | undefined): WishlistEntry[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text || '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<number>();
  const entries: WishlistEntry[] = [];
  for (const value of parsed) {
    const entry = entryOf(value);
    if (!entry || seen.has(entry.productId)) continue;
    seen.add(entry.productId);
    entries.push(entry);
  }
  return entries.slice(0, WISHLIST_LIMIT);
}

/** The stored wishlist as text: a cheap, stable snapshot for `useSyncExternalStore`. */
export function wishlistSnapshot(): string {
  return appStore.getString(STORAGE_KEY) ?? '';
}

/** The saved products, newest first: one entry per product, unreadable ones left out. */
export function readWishlist(): WishlistEntry[] {
  return parse(appStore.getString(STORAGE_KEY));
}

function announce(): void {
  for (const listener of listeners) listener();
}

function writeWishlist(entries: WishlistEntry[]): void {
  appStore.set(STORAGE_KEY, JSON.stringify(entries));
  announce();
}

/** Calls `listener` whenever the wishlist changes; returns the unsubscribe. */
export function subscribeWishlist(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether a product is saved, in a wishlist as read (`readWishlist`). */
export function inWishlist(entries: WishlistEntry[], productId: number): boolean {
  return entries.some((entry) => entry.productId === productId);
}

/** The number of saved products: what the Home header's heart shows. */
export function wishlistCount(): number {
  return readWishlist().length;
}

/** Saves a product at the top; 'full' (and nothing saved) once the wishlist holds `WISHLIST_LIMIT`. */
export function addToWishlist(product: WishlistProduct): 'added' | 'saved' | 'full' {
  const entries = readWishlist();
  if (inWishlist(entries, product.id)) return 'saved';
  if (entries.length >= WISHLIST_LIMIT) return 'full';
  const entry: WishlistEntry = {
    productId: product.id,
    name: product.name,
    ...(product.slug && { slug: product.slug }),
    ...(product.image && { image: product.image }),
    addedAt: new Date().toISOString(),
  };
  writeWishlist([entry, ...entries]);
  return 'added';
}

/** Takes a product off the wishlist; returns its entry and where it was, for Undo. */
export function removeFromWishlist(productId: number): { entry: WishlistEntry; index: number } | null {
  const entries = readWishlist();
  const index = entries.findIndex((entry) => entry.productId === productId);
  if (index < 0) return null;
  const [entry] = entries.splice(index, 1);
  writeWishlist(entries);
  return { entry, index };
}

/** Puts a removed entry back where it was (Undo). */
export function restoreWishlistEntry(entry: WishlistEntry, index: number): void {
  const entries = readWishlist();
  if (inWishlist(entries, entry.productId) || entries.length >= WISHLIST_LIMIT) return;
  entries.splice(Math.min(Math.max(0, index), entries.length), 0, entry);
  writeWishlist(entries);
}

/** Saves a product, or takes it off when it is saved. */
export function toggleWishlist(product: WishlistProduct): 'added' | 'removed' | 'full' {
  if (removeFromWishlist(product.id)) return 'removed';
  const result = addToWishlist(product);
  return result === 'full' ? 'full' : 'added';
}

// --- Display -------------------------------------------------------------------------------------

/** What a saved product comes in: "Sizes: A4, A5 · Colors: Red, Blue · Packs of 10"; '' for none. */
export function variantSummary(product: ProductJson): string {
  const variants = variantsOf(product);
  const parts: string[] = [];
  const sizes = variants.map((variant) => variant.sizeName).filter((size): size is string => Boolean(size));
  if (sizes.length > 0) parts.push(`${sizes.length === 1 ? 'Size' : 'Sizes'}: ${sizes.join(', ')}`);
  const colors = (product.colors ?? []).map((color) => color.name);
  if (colors.length > 0) parts.push(`${colors.length === 1 ? 'Color' : 'Colors'}: ${colors.join(', ')}`);
  const packs = [...new Set(variants.map((variant) => variant.pack?.pieces).filter((pieces): pieces is number => pieces !== undefined))];
  if (packs.length > 0) {
    const singles = variants.some((variant) => variant.single !== null);
    parts.push(`${singles ? 'Single pieces or packs' : 'Packs'} of ${packs.join(', ')}`);
  }
  return parts.join(' · ');
}

export type Availability = 'In stock' | 'Some sizes out of stock' | 'Out of stock';

/** Whether a saved product can be bought now: every variant, some, or none. */
export function availability(product: ProductJson): Availability {
  if (product.inStock === false) return 'Out of stock';
  const variants = variantsOf(product);
  if (variants.length === 0) return product.inStock === true ? 'In stock' : 'Out of stock';
  const buyable = variants.filter((variant) => !variant.tracked || offersOf(variant).some((offer) => variant.stock >= offer.pieces));
  if (buyable.length === 0) return 'Out of stock';
  return buyable.length < variants.length ? 'Some sizes out of stock' : 'In stock';
}

// When MMKV opens late, products saved meanwhile go on top of the saved list, within the limit.
appStore.setMerge(STORAGE_KEY, (stored, memory) => {
  const saved = parse(stored);
  const added = parse(memory).filter((entry) => !inWishlist(saved, entry.productId));
  return JSON.stringify([...added, ...saved].slice(0, WISHLIST_LIMIT));
});
appStore.subscribe(announce);

/** The saved products, re-read when the wishlist changes. */
export function useWishlist(): WishlistEntry[] {
  const snapshot = useSyncExternalStore(subscribeWishlist, wishlistSnapshot, wishlistSnapshot);
  return useMemo(() => parse(snapshot), [snapshot]);
}
