// Ported from bdh lib/client/__tests__/wishlist.test.ts at d0cd952 (localStorage → appStore).
import type { ProductJson } from '@/lib/client/purchase';
import { appStore } from '@/storage/kv';

import {
  addToWishlist,
  availability,
  inWishlist,
  readWishlist,
  removeFromWishlist,
  restoreWishlistEntry,
  subscribeWishlist,
  toggleWishlist,
  variantSummary,
  WISHLIST_LIMIT,
  wishlistCount,
} from '../wishlist';

let events: number;
let unsubscribe: () => void;

beforeEach(() => {
  appStore.remove('wishlist');
  events = 0;
  unsubscribe = subscribeWishlist(() => events++);
});
afterEach(() => unsubscribe());

const pen = { id: 1, name: 'Blue Ball Pen', slug: 'blue-ball-pen', image: 'https://res.cloudinary.com/x/pen.jpg', price: '50.0' };
const markers = { id: 5, name: 'Marker Set', slug: 'marker-set', image: null, price: '200.0' };

test('saves products newest first, without their price, and tells the screens', () => {
  expect(addToWishlist(pen)).toBe('added');
  expect(addToWishlist(markers)).toBe('added');
  expect(events).toBe(2);
  expect(readWishlist().map((entry) => entry.productId)).toEqual([5, 1]);
  const [, saved] = readWishlist();
  expect(saved).toEqual({
    productId: 1,
    name: 'Blue Ball Pen',
    slug: 'blue-ball-pen',
    image: 'https://res.cloudinary.com/x/pen.jpg',
    addedAt: expect.any(String),
  });
  expect(appStore.getString('wishlist')).not.toContain('price');
  expect(wishlistCount()).toBe(2);
});

test('a product is saved once', () => {
  addToWishlist(pen);
  expect(addToWishlist(pen)).toBe('saved');
  expect(wishlistCount()).toBe(1);
  appStore.set(
    'wishlist',
    JSON.stringify([{ productId: 1, name: 'Pen' }, { productId: 1, name: 'Pen again' }, { productId: '2' }, { productId: -3 }, null, { productId: 4 }]),
  );
  expect(readWishlist()).toEqual([
    { productId: 1, name: 'Pen', addedAt: '' },
    { productId: 4, name: 'Product', addedAt: '' },
  ]);
});

test('unreadable storage is an empty wishlist', () => {
  appStore.set('wishlist', '{not json');
  expect(readWishlist()).toEqual([]);
  appStore.set('wishlist', '{"productId": 1}');
  expect(readWishlist()).toEqual([]);
  expect(addToWishlist(pen)).toBe('added');
  expect(wishlistCount()).toBe(1);
});

test('the heart toggles a product, and Undo puts it back where it was', () => {
  addToWishlist(pen);
  addToWishlist(markers);
  addToWishlist({ id: 9, name: 'Eraser' });
  expect(toggleWishlist(markers)).toBe('removed');
  expect(inWishlist(readWishlist(), 5)).toBe(false);
  expect(toggleWishlist(markers)).toBe('added');
  expect(readWishlist().map((entry) => entry.productId)).toEqual([5, 9, 1]);

  const removed = removeFromWishlist(9)!;
  expect(removed.index).toBe(1);
  expect(removeFromWishlist(9)).toBeNull();
  restoreWishlistEntry(removed.entry, removed.index);
  expect(readWishlist().map((entry) => entry.productId)).toEqual([5, 9, 1]);
  restoreWishlistEntry(removed.entry, removed.index);
  expect(wishlistCount()).toBe(3);
});

test(`holds at most ${WISHLIST_LIMIT} products and never drops one to make room`, () => {
  for (let id = 1; id <= WISHLIST_LIMIT; id += 1) expect(addToWishlist({ id, name: `Product ${id}` })).toBe('added');
  expect(addToWishlist({ id: 1000, name: 'One more' })).toBe('full');
  expect(toggleWishlist({ id: 1000, name: 'One more' })).toBe('full');
  expect(wishlistCount()).toBe(WISHLIST_LIMIT);
  expect(inWishlist(readWishlist(), 1)).toBe(true);
});

const notebook: ProductJson = {
  id: 2,
  name: 'Notebook',
  price: '90.0',
  stock: 12,
  trackStockQuantity: true,
  inStock: true,
  sellSingle: true,
  sellPack: true,
  packSize: 10,
  packPrice: '850.0',
  colors: [
    { name: 'Pink', hex: '#F48FB1' },
    { name: 'Blue', hex: '#1565C0' },
  ],
};

const sized: ProductJson = {
  id: 5,
  name: 'Marker Set',
  price: '200.0',
  hasSizes: true,
  inStock: true,
  trackStockQuantity: true,
  sizes: [
    { id: 1, sizeName: 'Small', price: '200.0', stock: 0, status: 'active' },
    { id: 2, sizeName: 'Medium', price: '220.0', stock: 10, status: 'active', sellSingle: false, sellPack: true, packSize: 12, packPrice: '2400.0' },
    { id: 3, sizeName: 'Large', price: '260.0', stock: 4, status: 'inactive' },
  ],
};

test('sums up what a product comes in', () => {
  expect(variantSummary({ id: 1, name: 'Pen', price: '50.0' })).toBe('');
  expect(variantSummary(notebook)).toBe('Colors: Pink, Blue · Single pieces or packs of 10');
  // Active sizes only; Medium is sold only in packs.
  expect(variantSummary(sized)).toBe('Sizes: Small, Medium · Single pieces or packs of 12');
  expect(variantSummary({ ...notebook, sellSingle: false, colors: notebook.colors!.slice(0, 1) })).toBe('Color: Pink · Packs of 10');
});

test('says whether a product can be bought now', () => {
  expect(availability(notebook)).toBe('In stock');
  // Small has none, and Medium's 10 pieces don't make a pack of 12.
  expect(availability(sized)).toBe('Out of stock');
  const medium = sized.sizes![1];
  expect(availability({ ...sized, sizes: [sized.sizes![0], { ...medium, stock: 24 }] })).toBe('Some sizes out of stock');
  expect(availability({ ...notebook, stock: 0, inStock: false })).toBe('Out of stock');
  // Not tracked: always in stock.
  expect(availability({ ...notebook, stock: 0, trackStockQuantity: false, inStock: true })).toBe('In stock');
});
