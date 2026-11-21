// Vendored from bdh lib/__tests__/product-view.test.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { parseProductView, PRODUCT_VIEW_COOKIE, productViewCookie } from '../product-view';

describe('product view', () => {
  test('the saved view, grid by default', () => {
    expect(parseProductView('list')).toBe('list');
    expect(parseProductView('grid')).toBe('grid');
    expect(parseProductView(undefined)).toBe('grid');
    expect(parseProductView('LIST')).toBe('grid');
    expect(parseProductView('table')).toBe('grid');
  });

  test('the cookie is kept a year on every page', () => {
    expect(PRODUCT_VIEW_COOKIE).toBe('product_view');
    expect(productViewCookie('list')).toBe('product_view=list; Path=/; Max-Age=31536000; SameSite=Lax');
  });
});
