// Not vendored: the website's lib/client/cart.ts keeps the cart in localStorage, the app in MMKV
// (src/cart). The vendored purchase.ts and its test import the line types from this path.
export type { CartItem, CartLine } from '@/cart/types';
