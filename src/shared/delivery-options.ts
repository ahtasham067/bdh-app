// Vendored from bdh lib/delivery-options.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// Delivery options (added after the port), shared by the checkout and the server: normal delivery,
// anywhere in Pakistan, within 7 days and without a delivery time; and urgent delivery, within the
// city, at a delivery time the customer picks, for its own charge (when the admin offers it).

export type DeliveryOption = 'normal' | 'urgent';

/** What the checkout says under normal delivery (the client's words). */
export const NORMAL_DELIVERY_NOTE = 'Delivery will be available within 7 days';

/** What a normal-delivery order stores as its delivery time (it has none). */
export const NORMAL_DELIVERY_SLOT = 'Normal delivery (within 7 days)';

/** The option a request names; null for none (older pages: the delivery time decides, as before). */
export function parseDeliveryOption(value: unknown): DeliveryOption | null | 'invalid' {
  if (value === undefined || value === null || value === '') return null;
  return value === 'normal' || value === 'urgent' ? value : 'invalid';
}

/** "Normal delivery", "Urgent delivery". */
export function deliveryOptionLabel(option: DeliveryOption): string {
  return option === 'urgent' ? 'Urgent delivery' : 'Normal delivery';
}

/** The longest place name an order or a saved address keeps. */
export const MAX_PLACE_LENGTH = 300;
