// The cart's line shapes, as the website stores them (bdh lib/client/cart.ts at d0cd952), so lines
// move between the website's shape, the cart quote and the order unchanged.

/** A product with the choices made for it, before a quantity is given. */
export interface CartItem {
  /** The product id (lines saved earlier may hold "product-size"). */
  id: number | string;
  product_id?: number;
  name?: string;
  /** Price of one unit: a piece, a size, or a whole pack (the server prices every order again). */
  price?: number | string;
  /** The unit's price before its discount. */
  originalPrice?: number;
  image?: string;
  sizeId?: number;
  sizeName?: string;
  sizeCode?: string;
  color?: string;
  /** Absent for single pieces; 'bulk': pieces at the bulk price, from a minimum. */
  purchase?: 'pack' | 'bulk';
  /** Pieces in one pack, with `purchase: 'pack'`. */
  packSize?: number;
  /** The fewest pieces a bulk line may have, with `purchase: 'bulk'`. */
  bulkMin?: number;
  [field: string]: unknown;
}

export interface CartLine extends CartItem {
  quantity: number;
}
