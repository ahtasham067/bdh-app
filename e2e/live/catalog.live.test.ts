// The app's update prompts, catalog and contact form, live against the test stack with the app's own
// functions (docs/plans/live-api-e2e.md).
import {
  fetchBrand,
  fetchBrands,
  fetchCategories,
  fetchOrdering,
  fetchProduct,
  fetchProductById,
  fetchProducts,
  fetchProductsByIds,
  fetchRelated,
  fetchSettings,
  fetchStoreHours,
  fetchSuggestions,
} from '@/api/catalog';
import { fetchCities } from '@/api/checkout';
import { sendContactMessage } from '@/api/contact';
import { ApiError } from '@/api/errors';
import { fetchAppConfig, updateState } from '@/update/appConfig';

import { emails, freshEmail, freshStack, showBrands } from './stack';

beforeAll(async () => {
  await freshStack();
  await showBrands(5);
}, 120_000);

describe('config and update prompts', () => {
  // Jest runs as iOS: the stack sets an iOS minimum and latest version (the website's
  // scripts/parity/lib/stack.ts). Each check names the build it is for.
  test('the server’s versions drive the prompts', async () => {
    const config = await fetchAppConfig();
    expect(config).toEqual(
      expect.objectContaining({ minimumVersion: expect.any(String), latestVersion: expect.any(String), flags: expect.objectContaining({ push: true }) }),
    );
    const minimum = config.minimumVersion as string;
    const latest = config.latestVersion as string;
    // Below the minimum, checkout is blocked with the server's words; at it, not.
    expect(updateState(config, '0.0.1')).toMatchObject({ required: true, message: expect.any(String) });
    expect(updateState(config, minimum).required).toBe(false);
    // Below the newest: the soft prompt for it; at the newest, none.
    expect(updateState(config, minimum).newer).toBe(minimum === latest ? null : latest);
    expect(updateState(config, latest)).toMatchObject({ newer: null, required: false });
  });
});

describe('catalog', () => {
  test('settings, hours and the ordering status', async () => {
    const settings = await fetchSettings();
    expect(settings).toEqual(expect.objectContaining({ freeDeliveryThreshold: expect.any(Number), minimumOrderAmount: expect.any(Number) }));
    expect(await fetchStoreHours()).toEqual(expect.arrayContaining([expect.objectContaining({ day: expect.anything() })]));
    expect(await fetchOrdering()).toEqual(expect.objectContaining({ open: expect.any(Boolean) }));
  });

  test('categories, brands, one brand', async () => {
    const categories = await fetchCategories();
    expect(categories.length).toBeGreaterThan(0);
    const brands = await fetchBrands();
    expect(brands.length).toBeGreaterThan(0);
    const brand = await fetchBrand(brands[0].slug);
    expect(brand.slug).toBe(brands[0].slug);
    // The brands with products on sale in a category that has products.
    const [onSale] = (await fetchProducts({ page: 1, perPage: 1 })).products;
    const inCategory = await fetchBrands({ category: onSale.category! });
    expect(inCategory.length).toBeGreaterThan(0);
    expect(inCategory.every((entry) => entry.productCount > 0)).toBe(true);
  });

  test('products: a page, a category, a brand, sorted', async () => {
    const page = await fetchProducts({ page: 1, perPage: 5 });
    expect(page.products.length).toBeGreaterThan(0);
    expect(page.pagination.totalCount).toBeGreaterThanOrEqual(page.products.length);
    const category = page.products[0].category!;
    const inCategory = await fetchProducts({ category, page: 1, perPage: 50 });
    expect(inCategory.products.every((product) => product.category === category)).toBe(true);
    // The server sorts by the listed price; a product with sizes by its own rule.
    const cheapFirst = await fetchProducts({ sort: 'price_asc', page: 1, perPage: 20 });
    const prices = cheapFirst.products.filter((product) => !product.hasSizes).map((product) => Number(product.price));
    expect(prices.length).toBeGreaterThan(2);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    const brands = await fetchBrands();
    // Every live product has one of the shown brands: one brand has some of them, not all.
    const byBrand = await fetchProducts({ brand: brands[0].slug, page: 1, perPage: 50 });
    expect(byBrand.products.length).toBeGreaterThan(0);
    expect(byBrand.pagination.totalCount).toBeLessThan(page.pagination.totalCount as number);
  });

  test('a product by slug, by id, by ids, its related products; suggestions', async () => {
    const [first] = (await fetchProducts({ page: 1, perPage: 1 })).products;
    const bySlug = await fetchProduct(first.slug!);
    expect(bySlug.id).toBe(first.id);
    expect((await fetchProductById(first.id)).id).toBe(first.id);
    // A link with the id (a card for a product with no slug) opens the product: by slug first (the server may
    // match the number there too), then by id.
    expect((await fetchProduct(String(first.id))).id).toBe(first.id);
    expect((await fetchProductsByIds([first.id])).map((product) => product.id)).toEqual([first.id]);
    const related = await fetchRelated(first.id);
    expect(related.length).toBeGreaterThan(0);
    expect(related.every((product) => product.category === first.category && product.id !== first.id)).toBe(true);
    const words = first.name.split(/\s+/)[0];
    const suggestions = await fetchSuggestions({ q: words });
    expect(suggestions.products.length).toBeGreaterThan(0);
  });

  test('an unknown product is refused with a 404', async () => {
    await expect(fetchProduct('no-such-product-anywhere')).rejects.toMatchObject({ status: 404 });
    await expect(fetchProduct('no-such-product-anywhere')).rejects.toBeInstanceOf(ApiError);
  });

  test('cities: the courier’s list', async () => {
    expect(await fetchCities()).toEqual(expect.arrayContaining(['Live Lahore', 'Live Multan']));
  });
});

describe('contact', () => {
  test('a message reaches the shop by email, with the sender to reply to', async () => {
    const from = freshEmail('contact');
    const answer = await sendContactMessage({ name: 'Live Test', email: from, subject: 'A live question', message: 'Do you sell A4 paper?' });
    expect(answer).toEqual(expect.any(String));
    const sent = (await emails()).filter((email) => [email.replyTo ?? []].flat().includes(from));
    expect(sent).toEqual([expect.objectContaining({ subject: 'Contact Form: A live question' })]);
  });
});
