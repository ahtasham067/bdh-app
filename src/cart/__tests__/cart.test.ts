// Ported from bdh lib/client/__tests__/cart.test.ts at d0cd952 (localStorage → appStore).
import { appStore } from '@/storage/kv';

import {
  addToCart,
  cartItemCount,
  clearCart,
  isSameLine,
  lineTitle,
  orderItem,
  productQuantity,
  readCart,
  removeLine,
  setLineQuantity,
  setProductQuantity,
  subscribeCart,
} from '../cart';

let events: number;
let unsubscribe: () => void;

beforeEach(() => {
  appStore.remove('cart');
  events = 0;
  unsubscribe = subscribeCart(() => events++);
});
afterEach(() => unsubscribe());

const pen = { id: 1, product_id: 1, name: 'Blue Ball Pen', price: '50.0', image: '/pen.jpg' };

test('an unreadable cart reads as empty', () => {
  appStore.set('cart', '{not json');
  expect(readCart()).toEqual([]);
  expect(productQuantity(1)).toBe(0);
});

test('adds a product line, changes its quantity and removes it at 0, announcing each change', () => {
  setProductQuantity(pen, 1);
  expect(readCart()).toEqual([{ ...pen, quantity: 1 }]);
  setProductQuantity(pen, 3);
  expect(productQuantity(1)).toBe(3);
  setProductQuantity(pen, 0);
  expect(readCart()).toEqual([]);
  expect(events).toBe(3);
});

test('leaves sized lines of the same product alone', () => {
  const sized = { id: 1, product_id: 1, name: 'Blue Ball Pen - Large', quantity: 2, sizeId: 7 };
  appStore.set('cart', JSON.stringify([sized]));
  expect(productQuantity(1)).toBe(0);
  setProductQuantity(pen, 1);
  setProductQuantity(pen, 0);
  expect(readCart()).toEqual([sized]);
});

test('tells two sizes of one product apart, in both of the shapes the pages write', () => {
  const small = { id: 1, quantity: 1, sizeId: 7 };
  const large = { id: 1, quantity: 1, sizeId: 8 };
  expect(isSameLine(small, { ...small, quantity: 4 })).toBe(true);
  expect(isSameLine(small, large)).toBe(false);
  expect(isSameLine(small, { id: 1, quantity: 1 })).toBe(false);
  expect(isSameLine({ id: '1-7', quantity: 1, size_id: 7 }, { id: '1-7', quantity: 2, size_id: 7 })).toBe(true);
  expect(isSameLine({ id: '1-7', quantity: 1, size_id: 7 }, { id: '1-8', quantity: 1, size_id: 8 })).toBe(false);
  expect(isSameLine({ id: 1, quantity: 1 }, { id: 1, quantity: 5 })).toBe(true);
});

test('reads lines saved in earlier shapes in the current shape', () => {
  appStore.set(
    'cart',
    JSON.stringify([
      { id: '5-1', product_id: 5, name: 'Marker Set', price: 200, quantity: 1, size_id: 1, size_name: 'Small', size_code: 'S' },
      { id: 5, product_id: 5, name: 'Marker Set - Medium', price: 250, quantity: 2, sizeId: 2, sizeName: 'Medium' },
    ]),
  );
  expect(readCart()).toEqual([
    { id: 5, product_id: 5, name: 'Marker Set', price: 200, quantity: 1, sizeId: 1, sizeName: 'Small', sizeCode: 'S' },
    { id: 5, product_id: 5, name: 'Marker Set', price: 250, quantity: 2, sizeId: 2, sizeName: 'Medium' },
  ]);
  expect(lineTitle(readCart()[1])).toBe('Marker Set (Medium)');
});

test('adding merges into the same line; color and pack make lines of their own', () => {
  const pencil = { id: 9, product_id: 9, name: 'Pencil', image: '/pencil.jpg' };
  addToCart({ ...pencil, price: 20 }, 2);
  addToCart({ ...pencil, price: 20 }, 3);
  addToCart({ ...pencil, price: 20, color: 'Blue' }, 1);
  addToCart({ ...pencil, price: 180, color: 'Blue', purchase: 'pack', packSize: 10 }, 2);
  addToCart({ id: '5-1', product_id: 5, name: 'Marker Set', price: 200, size_id: 1, size_name: 'Small' }, 1);
  addToCart({ id: 5, name: 'Marker Set', price: 200, sizeId: 1, sizeName: 'Small' }, 1);

  const lines = readCart();
  expect(lines.map((line) => [lineTitle(line), line.quantity])).toEqual([
    ['Pencil', 5],
    ['Pencil (Blue)', 1],
    ['Pencil (Pack of 10, Blue)', 2],
    ['Marker Set (Small)', 2],
  ]);
  expect(cartItemCount()).toBe(10);
  expect(productQuantity(9)).toBe(5);
  expect(orderItem(lines[2])).toEqual({
    id: 9,
    product_id: 9,
    name: 'Pencil (Pack of 10, Blue)',
    price: 180,
    image: '/pencil.jpg',
    quantity: 2,
    color: 'Blue',
    purchase: 'pack',
    packSize: 10,
  });
  expect(orderItem(lines[3])).toMatchObject({ product_id: 5, sizeId: 1 });
  expect(orderItem(lines[0])).not.toHaveProperty('purchase');

  setLineQuantity(lines[2], 4);
  expect(cartItemCount()).toBe(12);
  removeLine(lines[1]);
  expect(readCart().map(lineTitle)).toEqual(['Pencil', 'Pencil (Pack of 10, Blue)', 'Marker Set (Small)']);
  clearCart();
  expect(cartItemCount()).toBe(0);
});

test('adding nothing changes nothing', () => {
  addToCart({ id: 1, name: 'Blue Ball Pen', price: 50 }, 0);
  expect(readCart()).toEqual([]);
  expect(events).toBe(0);
});
