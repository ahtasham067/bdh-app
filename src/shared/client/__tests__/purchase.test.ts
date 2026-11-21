// Vendored from bdh lib/client/__tests__/purchase.test.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import type { CartLine } from '../cart';
import {
  cardSwatches,
  cartItemFor,
  choiceLabel,
  colorOnlyChoice,
  listingPrice,
  missingChoiceMessage,
  needsChoice,
  piecesInCart,
  stockLimitMessage,
  defaultColor,
  startingChoice,
  stockText,
  unitsAvailable,
  variantsOf,
  type ProductJson,
  listingUnitText,
  offerName,
} from '../purchase';

const pencil: ProductJson = {
  id: 1,
  name: 'Pencil',
  price: '20.0',
  sellingPrice: '20.0',
  hasDiscount: false,
  stock: 15,
  trackStockQuantity: true,
  hasSizes: false,
  sellSingle: true,
  sellPack: true,
  packSize: 10,
  packPrice: '170.0',
  packSellingPrice: '180.0',
  packHasDiscount: true,
};

const markers: ProductJson = {
  id: 2,
  name: 'Marker',
  price: '45.0',
  hasSizes: true,
  trackStockQuantity: true,
  colors: [{ name: 'Red', hex: '#D32F2F' }],
  sizes: [
    { id: 21, sizeName: 'Small', sizeCode: 'S', price: '45.0', sellingPrice: '50.0', hasDiscount: true, stock: 4, status: 'active' },
    { id: 22, sizeName: 'Medium', sizeCode: 'M', price: null, sellingPrice: null, hasDiscount: false, stock: 25, status: 'active', isDefault: true,
      sellSingle: false, sellPack: true, packSize: 12, packPrice: '700.0', packSellingPrice: '700.0', packHasDiscount: false },
    { id: 23, sizeName: 'Large', sizeCode: 'L', price: '60.0', stock: 9, status: 'inactive' },
  ],
};

test('reads a product without sizes as one variant sold as pieces and packs', () => {
  const [variant] = variantsOf(pencil);
  expect(variant).toMatchObject({ sizeId: null, stock: 15, tracked: true });
  expect(variant.single).toEqual({ unit: 'single', price: 20, originalPrice: 20, hasDiscount: false, pieces: 1, minQuantity: 1 });
  expect(variant.pack).toEqual({ unit: 'pack', price: 170, originalPrice: 180, hasDiscount: true, pieces: 10, minQuantity: 1 });
  expect(needsChoice(pencil)).toBe(true);
  expect(needsChoice({ ...pencil, sellPack: false })).toBe(false);
});

test('reads active sizes as variants, each with its own units', () => {
  const variants = variantsOf(markers);
  expect(variants.map((variant) => [variant.sizeName, variant.single?.price ?? null, variant.pack?.price ?? null])).toEqual([
    ['Small', 45, null],
    ['Medium', null, 700],
  ]);
  expect(needsChoice(markers)).toBe(true);
});

test('the customer picks the size and the color; only a lone one is chosen for them', () => {
  // Two active sizes: none chosen, whatever the default; a lone color is the product's color.
  expect(startingChoice(markers)).toEqual({ variant: undefined, color: 'Red' });
  const twoColors = { ...markers, colors: [{ name: 'Red', hex: '#D32F2F' }, { name: 'Blue', hex: '#1565C0' }] };
  expect(startingChoice(twoColors).color).toBeNull();
  expect(defaultColor(twoColors)).toBe('Red');
  // One color and nothing else to choose: straight into the cart; several: the dialog shows them.
  const plain = { id: 9, name: 'Eraser', price: '10.0', stock: 5 };
  expect(needsChoice({ ...plain, colors: [{ name: 'Pink', hex: '#F48FB1' }] })).toBe(false);
  expect(needsChoice({ ...plain, colors: twoColors.colors })).toBe(true);
  // One active size (Large is inactive) is chosen.
  const oneSize = { ...markers, sizes: markers.sizes!.filter((size) => size.sizeName !== 'Medium') };
  expect(startingChoice(oneSize).variant?.sizeName).toBe('Small');
  // A product without sizes is its own variant; no colors, no color.
  expect(startingChoice(pencil)).toMatchObject({ variant: { sizeId: null, stock: 15 }, color: null });
});

test("the card's button says what has to be chosen", () => {
  const twoColors = [{ name: 'Red', hex: '#D32F2F' }, { name: 'Blue', hex: '#1565C0' }];
  const plain = { id: 9, name: 'Chart paper', price: '30.0', stock: 5 };
  expect(choiceLabel(markers)).toBe('Choose size');
  // Listed products don't carry their sizes, only hasSizes.
  expect(choiceLabel({ ...plain, hasSizes: true })).toBe('Choose size');
  expect(choiceLabel({ ...plain, colors: twoColors })).toBe('Choose color');
  expect(choiceLabel({ ...markers, colors: twoColors })).toBe('Choose options');
  // Single piece or pack (and a color with it): options.
  expect(choiceLabel(pencil)).toBe('Choose options');
  expect(choiceLabel({ ...pencil, colors: twoColors })).toBe('Choose options');
});

test('with the color picked on the card, the button asks only for the rest', () => {
  const twoColors = [{ name: 'Red', hex: '#D32F2F' }, { name: 'Blue', hex: '#1565C0' }];
  const colorChosen = { colorChosen: true };
  expect(choiceLabel({ ...markers, colors: twoColors }, colorChosen)).toBe('Choose size');
  expect(choiceLabel({ ...pencil, colors: twoColors }, colorChosen)).toBe('Choose options');
  // Nothing changes for a product without several colors.
  expect(choiceLabel(markers, colorChosen)).toBe('Choose size');
  expect(choiceLabel(pencil, colorChosen)).toBe('Choose options');
});

test('the colors are the only choice of a product without sizes sold one way', () => {
  const twoColors = [{ name: 'Red', hex: '#D32F2F' }, { name: 'Blue', hex: '#1565C0' }];
  const notebook = { ...pencil, sellPack: false, colors: twoColors };
  expect(colorOnlyChoice(notebook)).toBe(true);
  // One color is no choice; sizes or single piece / pack are another choice.
  expect(colorOnlyChoice({ ...notebook, colors: twoColors.slice(0, 1) })).toBe(false);
  expect(colorOnlyChoice({ ...notebook, colors: undefined })).toBe(false);
  expect(colorOnlyChoice({ ...pencil, colors: twoColors })).toBe(false);
  expect(colorOnlyChoice({ ...markers, colors: twoColors })).toBe(false);
  expect(colorOnlyChoice({ ...notebook, hasSizes: true })).toBe(false);
});

test('a card shows the swatches that fit its row, and +N for the rest', () => {
  expect(cardSwatches(2, 3)).toEqual({ shown: 2, more: 0 });
  expect(cardSwatches(3, 3)).toEqual({ shown: 3, more: 0 });
  // A fourth doesn't fit: two swatches and "+2" fill the row of three.
  expect(cardSwatches(4, 3)).toEqual({ shown: 2, more: 2 });
  expect(cardSwatches(20, 4)).toEqual({ shown: 3, more: 17 });
});

test('names every missing choice', () => {
  expect(missingChoiceMessage(['size'])).toBe('Please select a size before adding this product to your cart.');
  expect(missingChoiceMessage(['color'])).toBe('Please select a color before adding this product to your cart.');
  expect(missingChoiceMessage(['size', 'color'])).toBe('Please select a size and a color before adding this product to your cart.');
});

test('a discount of 0, or one not below the price, is not shown', () => {
  const [variant] = variantsOf({ ...pencil, price: '20.0', sellingPrice: '20.0', hasDiscount: true, packPrice: '180.0', packHasDiscount: true });
  expect(variant.single).toMatchObject({ hasDiscount: false, originalPrice: 20 });
  expect(variant.pack).toMatchObject({ hasDiscount: false, originalPrice: 180 });
});

test('15 pieces make 1 pack and 5 singles, counting what is in the cart', () => {
  const [variant] = variantsOf(pencil);
  expect(unitsAvailable(variant, variant.pack!, 0)).toBe(1);
  expect(unitsAvailable(variant, variant.single!, 10)).toBe(5);
  expect(unitsAvailable(variant, variant.pack!, 10)).toBe(0);
  expect(stockLimitMessage(variant, variant.pack!, 10)).toBe('There are not enough pieces in stock for a pack of 10 with what is already in your cart.');
  expect(stockLimitMessage(variant, variant.single!, 12)).toBe('Only 3 pieces are available with what is already in your cart.');
  expect(stockText(variant, variant.pack!)).toBe('1 pack in stock');
  expect(stockText({ ...variant, stock: 7 }, variant.pack!)).toBe('Not enough pieces for a pack');
  expect(unitsAvailable({ ...variant, tracked: false }, variant.pack!, 500)).toBe(Number.POSITIVE_INFINITY);
});

test('the cart takes stock per size, across colors and units', () => {
  const lines: CartLine[] = [
    { id: 1, product_id: 1, quantity: 1, purchase: 'pack', packSize: 10 },
    { id: 1, product_id: 1, quantity: 3 },
    { id: 2, product_id: 2, sizeId: 22, color: 'Red', quantity: 2, purchase: 'pack', packSize: 12 },
    { id: 2, product_id: 2, sizeId: 21, color: 'Red', quantity: 1 },
  ];
  expect(piecesInCart(lines, 1, null)).toBe(13);
  expect(piecesInCart(lines, 1, null, { id: 1 })).toBe(10);
  expect(piecesInCart(lines, 2, 22)).toBe(24);
  expect(piecesInCart(lines, 2, 21)).toBe(1);
});

test('the card price is the cheapest way in', () => {
  expect(listingPrice(pencil)).toEqual({ price: 20, originalPrice: null, from: false, packOf: null, bulkMin: null });
  expect(listingPrice({ ...pencil, sellPack: false, price: '15.0', hasDiscount: true })).toEqual({ price: 15, originalPrice: 20, from: false, packOf: null, bulkMin: null });
  expect(listingPrice({ ...pencil, sellSingle: false })).toEqual({ price: 170, originalPrice: 180, from: false, packOf: 10, bulkMin: null });
  expect(listingPrice(markers)).toEqual({ price: 45, originalPrice: null, from: true, packOf: null, bulkMin: null });
});

test('builds the cart entry with the size, color and unit', () => {
  const [, medium] = variantsOf(markers);
  expect(cartItemFor(markers, medium, medium.pack!, 'Red')).toEqual({
    id: 2,
    product_id: 2,
    name: 'Marker',
    image: undefined,
    price: 700,
    originalPrice: 700,
    sizeId: 22,
    sizeName: 'Medium',
    sizeCode: 'M',
    color: 'Red',
    purchase: 'pack',
    packSize: 12,
  });
});

describe('bulk (added after the port)', () => {
  const notebook = {
    id: 6,
    name: 'Notebook',
    price: '120.0',
    sellingPrice: '120.0',
    stock: 20,
    trackStockQuantity: true,
    sellSingle: true,
    sellPack: true,
    packMode: 'bulk' as const,
    packSize: 12,
    packPrice: '90.0',
    packSellingPrice: '100.0',
    packHasDiscount: true,
  };
  const bulkOnly = { ...notebook, sellSingle: false };

  test('the bulk offer: a piece at the bulk price, from the minimum up', () => {
    const [variant] = variantsOf(notebook);
    expect(variant.pack).toEqual({ unit: 'bulk', price: 90, originalPrice: 100, hasDiscount: true, pieces: 1, minQuantity: 12 });
    expect(offerName(variant.pack!)).toBe('Bulk (12+)');
    expect(variant.single?.minQuantity).toBe(1);
  });

  test('cards open the dialog for bulk; a bulk-only listing says it is per piece from the minimum', () => {
    expect(needsChoice(notebook)).toBe(true);
    expect(needsChoice(bulkOnly)).toBe(true);
    expect(choiceLabel(bulkOnly)).toBe('Choose options');
    const display = listingPrice(bulkOnly);
    expect(display).toMatchObject({ price: 90, packOf: null, bulkMin: 12 });
    expect(listingUnitText(display)).toBe(' each, 12 or more');
    expect(listingUnitText({ packOf: 10, bulkMin: null })).toBe(' / pack of 10');
  });

  test('a bulk cart line, its stock and messages', () => {
    const [variant] = variantsOf(notebook);
    const item = cartItemFor(notebook, variant, variant.pack!, null);
    expect(item).toMatchObject({ purchase: 'bulk', bulkMin: 12, price: 90 });
    expect(item).not.toHaveProperty('packSize');
    const lines: CartLine[] = [{ ...item, quantity: 13 }];
    expect(piecesInCart(lines, 6, null)).toBe(13);
    expect(stockText({ ...variant, stock: 8 }, variant.pack!)).toBe('Not enough pieces for bulk (12 or more)');
    expect(stockLimitMessage({ ...variant, stock: 8 }, variant.pack!, 0)).toBe('Only 8 pieces are available: bulk orders start at 12 pieces.');
  });
});
