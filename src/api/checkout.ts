// The checkout calls (API_CONTRACT "Endpoints the app uses"; openapi Cart, Orders, Checkout helpers):
// the cart quote, placing an order (with its Idempotency-Key), reading an order back (a customer's with
// the token, a guest's with the order's link token in the body), the customer's saved addresses and
// profile, and the place search. The server prices everything: the app shows its numbers and never
// works out a price, a delivery charge or a total (BUSINESS_RULES "Money").
import { api, authApi, call } from '@/api/client';
import type { CartLine } from '@/cart/cart';
import { orderItem } from '@/cart/cart';
import type { DeliveryOption } from '@/lib/delivery-options';

type Options = { signal?: AbortSignal };

export interface LatLng {
  lat: number;
  lng: number;
}

/** How delivery is priced, as /api/settings and every quote send it. */
export interface DeliverySettings {
  deliveryCharge?: number | null;
  /** 0: no free delivery. */
  freeDeliveryThreshold?: number | null;
  deliveryPricing?: 'flat' | 'distance';
  storeLocation?: LatLng | null;
  deliveryBaseCharge?: number | null;
  deliveryRatePerKm?: number | null;
  deliveryMinCharge?: number | null;
  /** The delivery area's radius, km from the shop. */
  deliveryMaxKm?: number | null;
  /** 0: no minimum. */
  minimumOrderAmount?: number | null;
  urgentEnabled?: boolean;
  urgentCharge?: number | null;
}

/** A cart line as the server prices it now. */
export interface QuotedLine {
  productId: number | null;
  sizeId: number | null;
  title: string;
  name: string;
  purchase: 'single' | 'pack' | 'bulk';
  packSize: number | null;
  minQuantity: number;
  color: string | null;
  quantity: number;
  unitPrice: number;
  originalPrice: number;
  /** Units this line can have; null when stock isn't tracked. */
  available: number | null;
  /** A line with any can't be ordered (the server's words). */
  problems: string[];
  priceChanged: boolean;
}

export type DeliveryStatus = 'priced' | 'needs_location' | 'to_confirm' | 'unavailable';

export interface CartQuote extends DeliverySettings {
  /** Every line can be ordered. */
  ok: boolean;
  lines: QuotedLine[];
  subtotal: number;
  /** Null until delivery is priced (no pin yet, urgent not offered); 0 while the shop is to confirm it. */
  deliveryCharges: number | null;
  /** Only the total is rounded; this row shows when it isn't 0. */
  roundingAdjustment: number;
  /** Null while delivery isn't priced. */
  total: number | null;
  delivery: {
    status: DeliveryStatus;
    distanceKm: number | null;
    maxKm: number | null;
    problem: 'not_configured' | 'urgent_off' | 'urgent_outside' | null;
    option: DeliveryOption | null;
    message: string | null;
  };
}

export interface QuoteOptions {
  deliveryLocation?: LatLng | null;
  deliveryOption?: DeliveryOption;
  /** The map couldn't load: the shop confirms the charge. */
  noDeliveryPin?: boolean;
}

const lineOf = (line: Partial<QuotedLine>): QuotedLine => ({
  productId: line.productId ?? null,
  sizeId: line.sizeId ?? null,
  title: line.title ?? line.name ?? '',
  name: line.name ?? line.title ?? '',
  purchase: line.purchase ?? 'single',
  packSize: line.packSize ?? null,
  minQuantity: line.minQuantity ?? 1,
  color: line.color ?? null,
  quantity: line.quantity ?? 0,
  unitPrice: Number(line.unitPrice ?? 0),
  originalPrice: Number(line.originalPrice ?? line.unitPrice ?? 0),
  available: line.available ?? null,
  problems: Array.isArray(line.problems) ? line.problems.filter((problem) => typeof problem === 'string') : [],
  priceChanged: line.priceChanged === true,
});

/** The quote request: the cart's lines as the website sends them, and the delivery the customer chose. */
export function quoteRequest(lines: CartLine[], { deliveryLocation, deliveryOption, noDeliveryPin }: QuoteOptions = {}) {
  return {
    items: lines.map(orderItem),
    ...(deliveryLocation && { deliveryLocation }),
    ...(deliveryOption && { deliveryOption }),
    ...(noDeliveryPin && !deliveryLocation && { noDeliveryPin: true }),
  };
}

/** The cart at today's prices and stock, with the bill (POST /api/cart/quote; 429 only with a pin). */
export async function fetchQuote(lines: CartLine[], options: QuoteOptions = {}, { signal }: Options = {}): Promise<CartQuote> {
  const body = quoteRequest(lines, options) as never;
  const data = (await call(api.POST('/api/cart/quote', { body, signal }))) as unknown as Partial<CartQuote> & { lines?: Partial<QuotedLine>[] };
  const delivery = (data.delivery ?? {}) as Partial<CartQuote['delivery']>;
  return {
    ...data,
    ok: data.ok !== false,
    lines: (data.lines ?? []).map(lineOf),
    subtotal: Number(data.subtotal ?? 0),
    deliveryCharges: data.deliveryCharges ?? null,
    roundingAdjustment: Number(data.roundingAdjustment ?? 0),
    total: data.total ?? null,
    delivery: {
      status: delivery.status ?? 'priced',
      distanceKm: delivery.distanceKm ?? null,
      maxKm: delivery.maxKm ?? null,
      problem: delivery.problem ?? null,
      option: delivery.option ?? null,
      message: delivery.message ?? null,
    },
  };
}

export interface ShippingAddress {
  name: string;
  email?: string;
  phone: string;
  address: string;
}

/** POST /api/orders's body (openapi OrderRequest), cash on delivery. */
export interface OrderBody {
  guest?: true;
  items: ReturnType<typeof orderItem>[];
  shippingAddress: ShippingAddress;
  paymentMethod: 'cod';
  deliveryOption: DeliveryOption;
  deliverySlot?: string;
  deliveryLocation?: LatLng;
  deliveryPlace?: string;
  noDeliveryPin?: true;
  instructions?: string;
  /** The quote's numbers: they only let the server notice a change; it prices the order again. */
  subtotal: number;
  deliveryCharges: number | null;
  total: number | null;
}

export interface PlacedOrder {
  orderId: string;
  /** Guests only: the order link's secret (secure store only, never logged). */
  guestToken?: string;
}

/**
 * Places the order with its Idempotency-Key: the same key and body sent again (a retry of the same tap)
 * get the first answer back, never a second order. A customer's goes with the token; a guest's without.
 */
export async function postOrder(body: OrderBody, key: string, { customer }: { customer: boolean }): Promise<PlacedOrder> {
  const client = customer ? authApi : api;
  const data = (await call(
    client.POST('/api/orders', { params: { header: { 'Idempotency-Key': key } }, body: body as never }),
  )) as unknown as Partial<PlacedOrder>;
  return { orderId: String(data.orderId ?? ''), ...(typeof data.guestToken === 'string' && { guestToken: data.guestToken }) };
}

export interface OrderItem {
  id: number | null;
  name: string;
  price: number | null;
  /** The cover when the order was placed; null without a picture. */
  image: string | null;
  quantity: number;
}

/** An order as the confirmation shows it (openapi Order). */
export interface OrderDetails {
  id: string;
  userPhoneNumber?: string | null;
  items: OrderItem[];
  shippingAddress: { name?: string; email?: string | null; phone?: string; address?: string; city?: string | null; zipCode?: string | null } | null;
  paymentMethod: string;
  deliverySlot: string;
  subtotal: number;
  deliveryCharges: number;
  total: number | null;
  status: string;
  guest?: boolean;
  instructions?: string;
  roundingAdjustment?: number;
  paymentStatus?: string;
  deliveryChargePending?: boolean;
}

const orderOf = (data: Record<string, unknown>): OrderDetails => {
  const order = data as unknown as OrderDetails & { subtotal: unknown; deliveryCharges: unknown };
  return {
    ...order,
    id: String(order.id),
    items: Array.isArray(order.items) ? order.items : [],
    shippingAddress: order.shippingAddress ?? null,
    subtotal: Number(order.subtotal ?? 0),
    deliveryCharges: Number(order.deliveryCharges ?? 0),
    total: order.total ?? null,
  };
};

/** One of the logged-in customer's orders. */
export async function fetchCustomerOrder(id: string, { signal }: Options = {}): Promise<OrderDetails> {
  return orderOf((await call(authApi.GET('/api/orders/{id}', { params: { path: { id: Number(id) } }, signal }))) as never);
}

/** A guest's order, opened with its link's token (in the body: never in a URL). */
export async function fetchGuestOrder(id: string, token: string, { signal }: Options = {}): Promise<OrderDetails> {
  return orderOf((await call(api.POST('/api/orders/{id}/guest', { params: { path: { id: Number(id) } }, body: { token }, signal }))) as never);
}

/** The logged-in customer (GET /api/me), to fill in the checkout. */
export interface Customer {
  id: number;
  name?: string | null;
  email?: string | null;
  phone_number?: string | null;
  address?: string | null;
}

export async function fetchMe({ signal }: Options = {}): Promise<Customer> {
  const data = (await call(authApi.GET('/api/me', { signal }))) as { user?: Customer };
  if (!data?.user) throw new Error('No customer in the answer');
  return data.user;
}

/** An address the customer saved at checkout (at most 5). */
export interface SavedAddress {
  id: number;
  label: string;
  address: string;
  place: string | null;
  location: LatLng | null;
}

export const MAX_SAVED_ADDRESSES = 5;

export async function fetchAddresses({ signal }: Options = {}): Promise<SavedAddress[]> {
  const data = await call(authApi.GET('/api/addresses', { signal }));
  return (Array.isArray(data) ? data : []) as SavedAddress[];
}

export async function saveAddress(entry: { label: string; address: string; place?: string | null; location?: LatLng | null }): Promise<SavedAddress> {
  const body = { label: entry.label, address: entry.address, ...(entry.place && { place: entry.place }), ...(entry.location && { location: entry.location }) };
  return (await call(authApi.POST('/api/addresses', { body }))) as unknown as SavedAddress;
}

export async function removeAddress(id: number): Promise<void> {
  await call(authApi.DELETE('/api/addresses/{id}', { params: { path: { id } } }));
}

/** A place search suggestion ("Farid Town" / "Sahiwal, Pakistan"). */
export interface PlaceSuggestion {
  placeId: string;
  label: string;
  main: string;
  secondary: string;
}

export interface PlaceDetails {
  placeId: string;
  address: string;
  city: string | null;
  lat: number;
  lng: number;
}

/** Suggestions for a typed place (Pakistan); `enabled` false when the shop has no place search. */
export async function searchPlaces(q: string, session: string, { signal }: Options = {}): Promise<{ enabled: boolean; suggestions: PlaceSuggestion[] }> {
  const data = (await call(api.GET('/api/places/autocomplete', { params: { query: { q, session } }, signal }))) as {
    enabled?: boolean;
    suggestions?: PlaceSuggestion[];
  };
  return { enabled: data?.enabled !== false, suggestions: Array.isArray(data?.suggestions) ? data.suggestions : [] };
}

export async function fetchPlace(id: string, session: string, { signal }: Options = {}): Promise<PlaceDetails> {
  return (await call(api.GET('/api/places/{id}', { params: { path: { id }, query: { session } }, signal }))) as unknown as PlaceDetails;
}
