// Sample products in the API's shapes (lib/client/purchase.ts ProductJson), as the designs draw them.
import type { CatalogProduct } from '@/api/catalog';

export const notebook: CatalogProduct = {
  id: 2,
  name: 'Red Notebook',
  slug: 'red-notebook',
  category: 'Stationery',
  price: '120.0',
  sellingPrice: '120.0',
  hasDiscount: false,
  stock: 10,
  trackStockQuantity: true,
  inStock: true,
  image: 'https://res.cloudinary.com/demo/image/upload/v1/bdh/notebook.jpg',
};

export const geometryBox: CatalogProduct = {
  id: 7,
  name: 'Geometry Box',
  slug: 'geometry-box',
  category: 'Stationery',
  price: '100.0',
  sellingPrice: '150.0',
  hasDiscount: true,
  stock: 4,
  trackStockQuantity: true,
  inStock: true,
  image: '/products/Geometry Box.jpg',
};

export const pencil: CatalogProduct = {
  id: 9,
  name: 'Café Crème Pencil',
  slug: 'cafe-creme-pencil',
  category: 'Stationery',
  price: '25.0',
  stock: 50,
  trackStockQuantity: true,
  inStock: true,
  image: 'https://res.cloudinary.com/demo/image/upload/v1/bdh/pencil.jpg',
  colors: [
    { name: 'Red', hex: '#B23A2E' },
    { name: 'Blue', hex: '#2F5BB7' },
    { name: 'Green', hex: '#2F7A55' },
    { name: 'Black', hex: '#000000' },
    { name: 'White', hex: '#FFFFFF' },
  ],
};

export const sketchPad: CatalogProduct = {
  id: 11,
  name: 'Sketch Pad',
  slug: 'sketch-pad',
  category: 'Art Supplies',
  price: '100.0',
  stock: 0,
  trackStockQuantity: true,
  inStock: false,
  image: 'https://res.cloudinary.com/demo/image/upload/v1/bdh/sketch.jpg',
};

export const markerSet: CatalogProduct = {
  id: 5,
  name: 'Marker Set',
  slug: 'marker-set',
  category: 'Art Supplies',
  price: '200.0',
  hasSizes: true,
  inStock: true,
  trackStockQuantity: true,
  sizes: [
    { id: 1, sizeName: 'Small', price: '200.0', stock: 5, status: 'active' },
    { id: 2, sizeName: 'Large', price: '260.0', stock: 4, status: 'active' },
  ],
};

/** Design 10b: a single piece at ₨100, or bulk at ₨85 a piece from 12 pieces. */
export const bulkBox: CatalogProduct = {
  id: 13,
  name: 'Eraser Box',
  slug: 'eraser-box',
  category: 'Stationery',
  price: '100.0',
  stock: 120,
  trackStockQuantity: true,
  inStock: true,
  sellPack: true,
  packMode: 'bulk',
  packSize: 12,
  packPrice: '85.0',
  image: null,
};

/** `count` pictures, the cover first (the gallery's 1, 3 and 5). */
export function pictures(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    url: `https://res.cloudinary.com/demo/image/upload/v1/bdh/p${index + 1}.jpg`,
    isCover: index === 0,
  }));
}
