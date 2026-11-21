// Vendored from bdh lib/__tests__/categories.test.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { categoryPath, categorySlug, findBySlug } from '../categories';

test('slugs from category names', () => {
  expect(categorySlug('General Store')).toBe('general-store');
  expect(categorySlug('Pens & Markers')).toBe('pens-markers');
  expect(categorySlug('  Café Crème ')).toBe('cafe-creme');
  expect(categorySlug('قلم')).toBe('قلم');
  expect(categoryPath('Art Supplies')).toBe('/categories/art-supplies');
  expect(categoryPath('قلم')).toBe(`/categories/${encodeURIComponent('قلم')}`);
});

test('finding a category by the slug in its URL', () => {
  const categories = [{ id: 1, name: 'Stationery' }, { id: 2, name: 'General Store' }, { id: 3, name: 'قلم' }];
  expect(findBySlug(categories, 'general-store')?.id).toBe(2);
  expect(findBySlug(categories, 'General-Store')?.id).toBe(2);
  expect(findBySlug(categories, encodeURIComponent('قلم'))?.id).toBe(3);
  expect(findBySlug(categories, 'toys')).toBeUndefined();
  expect(findBySlug(categories, '%E0%A4%A')).toBeUndefined();
});
