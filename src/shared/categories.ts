// Vendored from bdh lib/categories.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// Category page URLs: /categories/<slug>, the slug made from the category's name (categories have
// no slug column; names are unique among live categories).

/** Every category, as tiles (the home page's "View all"). */
export const CATEGORIES_PATH = '/categories';

/** "Pens & Markers" → "pens-markers"; letters of any script are kept. */
export function categorySlug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
}

/** The category's page, e.g. "/categories/general-store". */
export function categoryPath(name: string): string {
  return `/categories/${encodeURIComponent(categorySlug(name) || 'category')}`;
}

/** The category of a list whose slug is `slug` (as it appears in the URL, decoded or not). */
export function findBySlug<T extends { name: string }>(categories: T[], slug: string): T | undefined {
  let wanted = slug;
  try {
    wanted = decodeURIComponent(slug);
  } catch {
    // A malformed escape: compare it as it is.
  }
  return categories.find((category) => categorySlug(category.name) === wanted.toLowerCase());
}
