// The checkout calls (API_CONTRACT "Endpoints the app uses"; openapi Cart, Orders, Checkout helpers):
// the courier's cities, the cart quote (delivery to a city, or pickup from the shop), placing an order
// (with its Idempotency-Key), reading an order back (a customer's with the token, a guest's with the
// order's link token in the body), and the customer's saved addresses and profile. The server prices
// everything: the app shows its numbers and never works out a price, a delivery charge or a total
// (BUSINESS_RULES "Money", "Delivery or pickup").
import { api, authApi, call } from '@/api/client';
import type { CartLine } from '@/cart/cart';
import { orderItem } from '@/cart/cart';
import type { DeliveryType } from '@/lib/delivery-type';
import type { COD, OnlineMethodValue } from '@/lib/payments';

type Options = { signal?: AbortSignal };

/** Where a pickup order is collected (GET /api/settings `pickup`). */
export interface PickupOutlet {
  name: string;
  area: string;
  address: string;
  mapsUrl: string;
  note: string;
}

/** The courier's cities (GET /api/cities, Leopards' names, alphabetical); empty: pickup only. */
export async function fetchCities({ signal }: Options = {}): Promise<string[]> {
  const data = (await call(api.GET('/api/cities', { signal }))) as { cities?: { name?: unknown }[] };
  const names = (data?.cities ?? []).map((city) => (typeof city?.name === 'string' ? city.name.trim() : '')).filter(Boolean);
  return names;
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

/** priced, pickup, needs_city (none yet), unknown_city (not on the list), unavailable (no cities: pickup only). */
export type DeliveryStatus = 'priced' | 'pickup' | 'needs_city' | 'unknown_city' | 'unavailable';

export interface CartQuote {
  /** Every line can be ordered. */
  ok: boolean;
  lines: QuotedLine[];
  subtotal: number;
  /** Null until a listed city is chosen; 0 for pickup or a free delivery. */
  deliveryCharges: number | null;
  /** Only the total is rounded; this row shows when it isn't 0. */
  roundingAdjustment: number;
  /** Null while delivery isn't priced. */
  total: number | null;
  deliveryType: DeliveryType;
  /** Items subtotal from which delivery is free; 0: never. */
  freeDeliveryThreshold: number;
  /** 0: no minimum. */
  minimumOrderAmount: number;
  delivery: {
    status: DeliveryStatus;
    /** The city as the list writes it. */
    city: string | null;
    /** Delivered free (the free-delivery amount reached). */
    free: boolean;
    message: string | null;
  };
}

export interface QuoteOptions {
  deliveryType?: DeliveryType;
  /** Delivery: a city of the list; left out until one is chosen. */
  city?: string | null;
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
export function quoteRequest(lines: CartLine[], { deliveryType, city }: QuoteOptions = {}) {
  return {
    items: lines.map(orderItem),
    ...(deliveryType && { deliveryType }),
    ...(deliveryType !== 'pickup' && city && { city }),
  };
}

/** The cart at today's prices and stock, with the bill (POST /api/cart/quote). */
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
    deliveryType: data.deliveryType === 'pickup' ? 'pickup' : 'delivery',
    freeDeliveryThreshold: Number(data.freeDeliveryThreshold ?? 0),
    minimumOrderAmount: Number(data.minimumOrderAmount ?? 0),
    delivery: {
      status: delivery.status ?? 'priced',
      city: delivery.city ?? null,
      free: delivery.free === true,
      message: delivery.message ?? null,
    },
  };
}

/** Who receives it; a delivery also where (the address and a city of the list), a pickup neither. */
export interface ShippingAddress {
  name: string;
  email?: string;
  phone: string;
  address?: string;
  city?: string;
}

/** POST /api/orders's body (openapi OrderRequest): cash on delivery, or an online way (paid after it is placed). */
export interface OrderBody {
  guest?: true;
  items: ReturnType<typeof orderItem>[];
  shippingAddress: ShippingAddress;
  paymentMethod: typeof COD | OnlineMethodValue;
  deliveryType: DeliveryType;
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
/** The courier parcel of a delivery order, once the shop has booked it (the website's ParcelShipment). */
export interface Shipment {
  courier: string;
  trackingNumber: string;
  /** The courier's own words for where it is. */
  status: string | null;
  updatedAt?: string | null;
  events: { status: string; at: string | null }[];
}

export interface OrderDetails {
  id: string;
  userPhoneNumber?: string | null;
  items: OrderItem[];
  shippingAddress: { name?: string; email?: string | null; phone?: string; address?: string | null; city?: string | null; zipCode?: string | null } | null;
  paymentMethod: string;
  /** Orders placed since courier delivery; older ones leave it out. */
  deliveryType?: DeliveryType;
  deliverySlot: string;
  subtotal: number;
  deliveryCharges: number;
  total: number | null;
  status: string;
  guest?: boolean;
  instructions?: string;
  roundingAdjustment?: number;
  /** An online order's payment (src/shared/payments.ts); absent for cash on delivery. */
  paymentStatus?: string | null;
  deliveryChargePending?: boolean;
  createdAt?: string;
  /** Only once the parcel is booked. */
  shipment?: Shipment | null;
}

export const orderOf = (data: Record<string, unknown>): OrderDetails => {
  const order = data as unknown as OrderDetails & { subtotal: unknown; deliveryCharges: unknown };
  return {
    ...order,
    id: String(order.id),
    items: Array.isArray(order.items) ? order.items : [],
    shippingAddress: order.shippingAddress ?? null,
    subtotal: Number(order.subtotal ?? 0),
    deliveryCharges: Number(order.deliveryCharges ?? 0),
    total: order.total ?? null,
    shipment: order.shipment?.trackingNumber ? { ...order.shipment, events: Array.isArray(order.shipment.events) ? order.shipment.events : [] } : null,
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

/** An address the customer saved at checkout (at most 5); null city: saved before cities. */
export interface SavedAddress {
  id: number;
  label: string;
  address: string;
  city: string | null;
}

export const MAX_SAVED_ADDRESSES = 5;

export async function fetchAddresses({ signal }: Options = {}): Promise<SavedAddress[]> {
  const data = await call(authApi.GET('/api/addresses', { signal }));
  return (Array.isArray(data) ? data : []) as SavedAddress[];
}

export async function saveAddress(entry: { label: string; address: string; city: string }): Promise<SavedAddress> {
  return (await call(authApi.POST('/api/addresses', { body: entry }))) as unknown as SavedAddress;
}

/** Gives a saved address its city (one saved before cities, or whose city left the list). */
export async function setAddressCity(id: number, city: string): Promise<SavedAddress> {
  return (await call(authApi.PATCH('/api/addresses/{id}', { params: { path: { id } }, body: { city } }))) as unknown as SavedAddress;
}

export async function removeAddress(id: number): Promise<void> {
  await call(authApi.DELETE('/api/addresses/{id}', { params: { path: { id } } }));
}
