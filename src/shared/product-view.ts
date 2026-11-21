// Vendored from bdh lib/product-view.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// How product lists are shown: cards in a grid, or rows in a list. The customer's choice lives in a
// cookie, so the server renders the list the way it was left (no flash of the other layout).

export type ProductView = 'grid' | 'list';

export const PRODUCT_VIEW_COOKIE = 'product_view';

/** The saved view; anything unknown (or nothing) is the grid. */
export function parseProductView(value: string | null | undefined): ProductView {
  return value === 'list' ? 'list' : 'grid';
}

/** The cookie that remembers a view for a year, on every page. */
export function productViewCookie(view: ProductView): string {
  return `${PRODUCT_VIEW_COOKIE}=${view}; Path=/; Max-Age=31536000; SameSite=Lax`;
}
