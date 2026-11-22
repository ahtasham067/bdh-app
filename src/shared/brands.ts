// Vendored from bdh lib/brands.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// Brands (added after the port): a product may belong to one; categories stay shared, so a brand's
// page (/brands/<slug>) lists the categories that hold its products. The slug is stored with the brand
// (brands.slug), made from its name when the admin saves it.

export const BRANDS_PATH = '/brands';

/** The longest slug brands.slug takes (its check constraint). */
const SLUG_MAX = 100;

/**
 * "Dollar Pens" → "dollar-pens"; letters of any script are kept. Apostrophes go ("Dollar's" →
 * "dollars"), "&" reads "and" ("M&G" → "m-and-g"), and a name with no letters or digits at all is
 * "brand" (its uniqueness is checked like any other).
 */
export function brandSlug(name: string): string {
  // As categorySlug, except that marks joined to a letter (Urdu's hamza in ؤ, say) stay with it instead
  // of splitting the word, and the result is composed again (NFC), as browsers send it.
  const slug = name
    .replace(/['’`]/g, '')
    .replace(/&/g, ' and ')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .normalize('NFC')
    .slice(0, SLUG_MAX)
    .replace(/-+$/, '');
  return slug || 'brand';
}

/** A brand's page, e.g. "/brands/dollar". */
export function brandPath(slug: string): string {
  return `${BRANDS_PATH}/${encodeURIComponent(slug)}`;
}

/** A brand in the API's lists (GET /brands). */
export interface BrandSummary {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  /** Its products on sale (published, not archived). */
  productCount: number;
  /** Switched on (shown to customers) or off (the admin's only). */
  active?: boolean;
  /** Its logo (Cloudinary), when the admin uploaded one. */
  image?: string;
}

/** A brand a search names (GET /brands?search=), with the categories that hold its products. */
export interface BrandMatch extends BrandSummary {
  categories: BrandCategory[];
}

/** A brand's page narrowed to one of its categories, e.g. "/brands/dollar?category=Pens". */
export function brandCategoryPath(slug: string, category: string): string {
  return `${brandPath(slug)}?category=${encodeURIComponent(category)}`;
}

/** A category that holds a brand's products, on the brand's page (GET /brands/:slug). */
export interface BrandCategory {
  name: string;
  productCount: number;
}

export const BRAND_NAME_MAX = 80;
export const BRAND_DESCRIPTION_MAX = 1000;
