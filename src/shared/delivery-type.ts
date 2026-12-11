// Vendored from bdh lib/delivery-type.ts at faebcba: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// How an order reaches the customer (shared by the checkout, the admin and the server): delivered by
// courier to the city and address given, its charge worked out from the courier's rate card by weight and
// city (lib/server/courier-tariff.ts); or picked up from the shop's Outlet 1, free. Customers never see
// which courier service carries their parcel nor how long it takes: only the shop's own promise below.

import { outletAddress, STORE_OUTLETS, type StoreOutlet } from './store-contact';

export type DeliveryType = 'delivery' | 'pickup';

export const DELIVERY_TYPES: readonly DeliveryType[] = ['delivery', 'pickup'];

export const DELIVERY_TYPE_LABELS: Record<DeliveryType, string> = {
  delivery: 'Delivery',
  pickup: 'Pickup from shop',
};

/** The type a request names; null for none (an older page or app: delivery, as before). */
export function parseDeliveryType(value: unknown): DeliveryType | null | 'invalid' {
  if (value === undefined || value === null || value === '') return null;
  return value === 'delivery' || value === 'pickup' ? value : 'invalid';
}

/** The shop's delivery promise (the owner's words): the same for every courier service. */
export const NORMAL_DELIVERY_NOTE = 'Delivery will be available within 7 days';

/** What a delivery order stores as its delivery time (it has none). */
export const NORMAL_DELIVERY_SLOT = 'Normal delivery (within 7 days)';

/** What a pickup order stores as its delivery time. */
export const PICKUP_SLOT = 'Pickup from shop';

/** Where pickup orders are collected: Outlet 1 (the owner's choice). */
export const PICKUP_OUTLET: StoreOutlet = STORE_OUTLETS[0];

/** "Bharawan Di Hatti, Urdu Bazar, Sahiwal, Punjab, Pakistan". */
export const pickupAddress = () => outletAddress(PICKUP_OUTLET);

/** What the customer is told about collecting a pickup order. */
export const PICKUP_NOTE = 'We will call you when your order is ready to collect. Please bring your order number.';

// Before couriers: normal delivery, or urgent delivery in the city at a chosen time. Urgent delivery is
// gone; older orders keep their option, and an older page's 'normal' still means delivery.

export type DeliveryOption = 'normal' | 'urgent';

/** The option an older request names; null for none. */
export function parseDeliveryOption(value: unknown): DeliveryOption | null | 'invalid' {
  if (value === undefined || value === null || value === '') return null;
  return value === 'normal' || value === 'urgent' ? value : 'invalid';
}

/** "Normal delivery", "Urgent delivery" (an older order's option). */
export function deliveryOptionLabel(option: DeliveryOption): string {
  return option === 'urgent' ? 'Urgent delivery' : 'Normal delivery';
}
