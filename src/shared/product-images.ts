// Vendored from bdh lib/product-images.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { isPlaceholderImage } from '@/lib/images';

// A product's pictures (supabase/migrations/20261119000001_product_images.sql): at most 5, exactly one
// of them the cover. Cards, the cart and orders show the cover (the product's `image`); the product
// page shows them all, cover first, then in upload order. Shared by the admin's form, the API and the
// product page, so all three check and order them the same way.

export const MAX_PRODUCT_IMAGES = 5;

/** What an upload may be, judged by its first bytes on the server (sniffedContentType). */
export const PRODUCT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** The file picker's `accept`. */
export const PRODUCT_IMAGE_ACCEPT = PRODUCT_IMAGE_TYPES.join(',');

/** Vercel refuses request bodies over 4.5 MB, so one picture per request, at most 4 MB. */
export const MAX_PRODUCT_IMAGE_BYTES = 4 * 1024 * 1024;

export const PRODUCT_IMAGE_MESSAGES = {
  type: 'Only JPEG, PNG and WebP pictures can be uploaded.',
  size: 'Each picture must be smaller than 4 MB.',
  limit: `A product can have at most ${MAX_PRODUCT_IMAGES} pictures.`,
  missing: 'Choose a picture to upload.',
  notFound: 'That picture is no longer on this product.',
} as const;

/** One picture as the API answers it. */
export interface ProductImage {
  id: number;
  url: string;
  isCover: boolean;
  /** Upload order (admin answers only). */
  position?: number;
}

/** The problem with a file before it is sent (type by its declared type, size), or null. */
export function productImageProblem(file: { type: string; size: number }): string | null {
  if (!(PRODUCT_IMAGE_TYPES as readonly string[]).includes(file.type)) return PRODUCT_IMAGE_MESSAGES.type;
  if (file.size > MAX_PRODUCT_IMAGE_BYTES) return PRODUCT_IMAGE_MESSAGES.size;
  return null;
}

/** Cover first, then upload order. */
export function coverFirst<T extends { isCover: boolean; position?: number; id: number }>(images: readonly T[]): T[] {
  return [...images].sort((a, b) => Number(b.isCover) - Number(a.isCover) || (a.position ?? a.id) - (b.position ?? b.id));
}

/**
 * The addresses a product page shows, cover first: its pictures when it has several (the API's
 * `images`), else its one picture, else none (the placeholder).
 */
export function galleryUrls(product: { image?: string | null; images?: readonly { url: string; isCover: boolean; id: number }[] | null }): string[] {
  const images = product.images ?? [];
  if (images.length > 0) return coverFirst(images).map((image) => image.url);
  return product.image && !isPlaceholderImage(product.image) ? [product.image] : [];
}
