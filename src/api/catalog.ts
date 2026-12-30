// The catalog calls (API_CONTRACT "Endpoints the app uses"): products, categories, brands, the store's
// hours and today's ordering status. Products are typed as the website's own client reads them
// (lib/client/purchase.ts `ProductJson`, components/ink/product-card.tsx `InkProduct`).
import type { PickupOutlet } from '@/api/checkout';
import { api, call } from '@/api/client';
import { ApiError, UnexpectedResponseError } from '@/api/errors';
import type { BrandCategory, BrandMatch, BrandSummary } from '@/lib/brands';
import type { ProductJson } from '@/lib/client/purchase';
import type { OrderingStatus } from '@/lib/delivery-slots';
import type { StoreHours } from '@/lib/store-hours';

export type { OrderingStatus };

type Decimal = number | string | null | undefined;

/** A product as lists, suggestions and details send it. */
export interface CatalogProduct extends ProductJson {
  discountedPrice?: Decimal;
  discountPercentage?: Decimal;
  savingsAmount?: Decimal;
  category?: string | null;
  categoryId?: number | null;
  description?: string | null;
  priceRange?: string | null;
  featured?: boolean;
  brand?: { id: number; name: string; slug: string } | null;
  /** Details only, with 2 to 5 pictures: every picture, the cover first. */
  images?: { id: number; url: string; isCover: boolean }[];
}

export interface Category {
  id: number;
  name: string;
  description?: string | null;
  image?: string;
}

/** A list key for a category: an imported category answers its legacy id, which another can share (the website's key). */
export function categoryKey(category: Pick<Category, 'id' | 'name'>): string {
  return `${category.id}-${category.name}`;
}

export interface BrandDetail extends BrandSummary {
  categories: BrandCategory[];
}

export interface Pagination {
  currentPage: number;
  totalPages: number;
  totalCount?: number;
  perPage?: number;
}

export interface ProductPage {
  products: CatalogProduct[];
  pagination: Pagination;
}

/** What a product list asks for (`GET /api/products`). */
export interface ProductQuery {
  category?: string;
  brand?: string;
  search?: string;
  sort?: 'price_asc' | 'price_desc' | 'name';
  minPrice?: number;
  maxPrice?: number;
  featured?: boolean;
}

export interface SuggestionProduct {
  id: number;
  name: string;
  slug?: string | null;
  category?: string | null;
  price?: Decimal;
  originalPrice?: Decimal;
  discountedPrice?: Decimal;
  hasDiscount?: boolean;
  image?: string;
  inStock?: boolean;
  hasSizes?: boolean;
  priceRange?: string | null;
}

export interface Suggestions {
  products: SuggestionProduct[];
  brands: { name: string; slug: string; productCount: number; categories: string[] }[];
}

/** Products per list page (API_CONTRACT "Paging"). */
export const PER_PAGE = 20;
/** Featured products on Home (lib/server/storefront.ts `featuredProducts`). */
export const FEATURED_COUNT = 10;
/** Search suggestions shown while typing. */
export const SUGGESTION_LIMIT = 8;

type Options = { signal?: AbortSignal };

export async function fetchCategories({ signal }: Options = {}): Promise<Category[]> {
  const data = await call(api.GET('/api/categories', { signal }));
  return (Array.isArray(data) ? data : []) as Category[];
}

/** Active brands with their product counts, optionally those in one category or matching a search. */
export async function fetchBrands({ category, search, signal }: Options & { category?: string; search?: string } = {}): Promise<BrandMatch[]> {
  const query = { ...(category && { category }), ...(search && { search }) };
  const data = await call(api.GET('/api/brands', { params: { query }, signal }));
  const brands = (Array.isArray(data) ? data : []) as BrandMatch[];
  // A search answers each brand with its categories; the plain list may leave them out.
  return brands.map((brand) => ({ ...brand, categories: Array.isArray(brand.categories) ? brand.categories : [] }));
}

export async function fetchBrand(slug: string, { signal }: Options = {}): Promise<BrandDetail> {
  const data = await call(api.GET('/api/brands/{slug}', { params: { path: { slug } }, signal }));
  const brand = data as unknown as BrandDetail;
  return { ...brand, categories: Array.isArray(brand.categories) ? brand.categories : [] };
}

/** One page of products; sizes come with them, as the website's lists ask (they price the cards). */
/**
 * A page's products as the contract gives them (openapi Product: an id and a name at least); anything else
 * is an answer the app can't read, never an empty list (an empty list is a real "No products found").
 */
function productsOf(data: Partial<ProductPage> | null, path: string): CatalogProduct[] {
  if (!data || typeof data !== 'object' || !Array.isArray(data.products)) throw new UnexpectedResponseError(path, 'no products list');
  const bad = data.products.find((product) => !product || typeof product !== 'object' || typeof product.id !== 'number' || typeof product.name !== 'string');
  if (bad !== undefined) throw new UnexpectedResponseError(path, 'a product without an id or a name');
  return data.products;
}

export async function fetchProducts(query: ProductQuery & { page?: number; perPage?: number }, { signal }: Options = {}): Promise<ProductPage> {
  const { page = 1, perPage = PER_PAGE, featured, ...filters } = query;
  const params = {
    page,
    perPage,
    include_sizes: 'true' as const,
    ...(filters.category && { category: filters.category }),
    ...(filters.brand && { brand: filters.brand }),
    ...(filters.search && { search: filters.search }),
    ...(filters.sort && { sort: filters.sort }),
    ...(filters.minPrice !== undefined && { minPrice: filters.minPrice }),
    ...(filters.maxPrice !== undefined && { maxPrice: filters.maxPrice }),
    ...(featured && { featured: 'true' as const }),
  };
  const data = (await call(api.GET('/api/products', { params: { query: params }, signal }))) as unknown as Partial<ProductPage> | null;
  const products = productsOf(data, '/api/products');
  return {
    products,
    pagination: {
      currentPage: data?.pagination?.currentPage || page,
      totalPages: data?.pagination?.totalPages || 1,
      totalCount: data?.pagination?.totalCount ?? products.length,
      perPage: data?.pagination?.perPage ?? perPage,
    },
  };
}

/** Products by id, at most 100 (the wishlist's live prices). */
export async function fetchProductsByIds(ids: number[], { signal }: Options = {}): Promise<CatalogProduct[]> {
  if (ids.length === 0) return [];
  const data = (await call(
    api.GET('/api/products', { params: { query: { ids: ids.slice(0, 100).join(','), perPage: 100, include_sizes: 'true' } }, signal }),
  )) as unknown as Partial<ProductPage>;
  return Array.isArray(data.products) ? data.products : [];
}

export async function fetchSuggestions(
  { q, category, brand, limit = SUGGESTION_LIMIT }: { q: string; category?: string; brand?: string; limit?: number },
  { signal }: Options = {},
): Promise<Suggestions> {
  const query = { q, limit, ...(category && { category }), ...(brand && { brand }) };
  const data = (await call(api.GET('/api/products/search', { params: { query }, signal }))) as Partial<Suggestions>;
  return {
    products: Array.isArray(data.products) ? data.products : [],
    brands: Array.isArray(data.brands) ? data.brands.map((entry) => ({ ...entry, categories: entry.categories ?? [] })) : [],
  };
}

/**
 * A product by its link: its slug first, then (when that finds nothing and the link is a number) its id, as the
 * website's product page does (`/products/12`, how a card links a product with no slug). Any other failure is
 * that failure.
 */
export async function fetchProduct(slugOrId: string, { signal }: Options = {}): Promise<CatalogProduct> {
  try {
    const data = await call(api.GET('/api/products/by-slug/{slug}', { params: { path: { slug: slugOrId }, query: { include_sizes: 'true' } }, signal }));
    return data as unknown as CatalogProduct;
  } catch (error) {
    const id = /^\d+$/.test(slugOrId) ? Number(slugOrId) : NaN;
    if (error instanceof ApiError && error.status === 404 && Number.isSafeInteger(id) && id > 0) return fetchProductById(id, { signal });
    throw error;
  }
}

/** A product by id with its sizes (the options sheet refreshes the listed product's stock with it). */
export async function fetchProductById(id: number, { signal }: Options = {}): Promise<CatalogProduct> {
  const data = await call(api.GET('/api/products/{id}', { params: { path: { id }, query: { include_sizes: 'true' } }, signal }));
  return data as unknown as CatalogProduct;
}

/** Up to 12 products of the same category. A failure is thrown; the product screen then shows none (they are extra, as on the website). */
export async function fetchRelated(id: number, { signal }: Options = {}): Promise<CatalogProduct[]> {
  const data = (await call(api.GET('/api/products/{id}/related', { params: { path: { id } }, signal }))) as { data?: unknown };
  return Array.isArray(data?.data) ? (data.data as CatalogProduct[]) : [];
}

/** What the catalog screens read of the store settings (GET /api/settings). */
/** The store's public settings (GET /api/settings): free delivery, the minimum order, hours, the pickup outlet and the switches. */
export interface StoreSettings {
  /** Items subtotal from which delivery is free; 0: never. */
  freeDeliveryThreshold?: number;
  /** 0: no minimum. */
  minimumOrderAmount?: number;
  storeHours?: StoreHours;
  pickup?: PickupOutlet;
  whatsappConfirmation?: boolean;
  /** Online payment (PayFast): the ways offered, whether it is a test (`sandbox`), and how long an unpaid order is held. */
  onlinePayments?: { enabled?: boolean; provider?: string; mode?: string; methods?: string[]; timeoutMinutes?: number };
}

export async function fetchSettings({ signal }: Options = {}): Promise<StoreSettings> {
  return (await call(api.GET('/api/settings', { signal }))) as unknown as StoreSettings;
}

export async function fetchStoreHours({ signal }: Options = {}): Promise<StoreHours | null> {
  const data = (await call(api.GET('/api/store-hours', { signal }))) as { storeHours?: StoreHours };
  return Array.isArray(data?.storeHours) ? data.storeHours : null;
}

export async function fetchOrdering({ signal }: Options = {}): Promise<OrderingStatus> {
  return (await call(api.GET('/api/ordering', { signal }))) as unknown as OrderingStatus;
}
