// Vendored from bdh lib/delivery-cities.ts at faebcba: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// The shop's city list: the cities Leopards delivers to, from Leopards' own list only (getAllCities,
// saved in courier_cities by "Update Leopards cities" and the daily courier-sync cron; docs/COURIER.md,
// "Cities"). It is the City list of checkout, saved addresses, the manual order page and GET /cities, and
// the check of an order's city: the shop delivers only where Leopards does. Shared by the browser and the
// server; it imports nothing. Names are Leopards' own, exactly as it writes them.

/** A city on the list: Leopards' name, and its city id when that name is Leopards' only city of the name. */
export interface DeliveryCity {
  name: string;
  /** Leopards' id for it; null when Leopards lists the name under several ids (the booking then asks staff). */
  id: string | null;
}

/** One city of a courier's list, as courier_cities saves it. */
export interface CourierCityRow {
  id: string;
  name: string;
  allowAsDestination?: boolean | null;
}

export const CITY_MESSAGES = {
  required: 'Please choose your city from the list.',
  unavailable: 'Delivery is not available right now, please choose Pickup.',
} as const;

/** How names compare: case, dots, spaces and other punctuation aside ("D.G. Khan" is "dg khan" is "DG-KHAN"). */
export function cityNameKey(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Whether two names are the same place by that rule (the delivery zone: the customer's city is the shop's). */
export function sameCityName(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const left = cityNameKey(a);
  return left !== '' && left === cityNameKey(b);
}

const byId = (a: CourierCityRow, b: CourierCityRow) => a.id.localeCompare(b.id, 'en', { numeric: true });

/**
 * The list customers choose from: the courier's cities that take deliveries (a flag that isn't false),
 * one per name (the first by id gives the name as written), alphabetical.
 */
export function deliveryCityList(rows: readonly CourierCityRow[]): DeliveryCity[] {
  const byKey = new Map<string, { name: string; ids: Set<string> }>();
  for (const row of [...rows].sort(byId)) {
    if (row.allowAsDestination === false) continue;
    const name = row.name.trim();
    const key = cityNameKey(name);
    if (!key) continue;
    const entry = byKey.get(key);
    if (entry) entry.ids.add(row.id);
    else byKey.set(key, { name, ids: new Set([row.id]) });
  }
  return [...byKey.values()]
    .map(({ name, ids }) => ({ name, id: ids.size === 1 ? [...ids][0] : null }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
}

/** The list's city a value names (case, dots and spaces aside), or null: not a string, blank, or not on the list. */
export function listedCity(value: unknown, list: readonly DeliveryCity[]): DeliveryCity | null {
  if (typeof value !== 'string') return null;
  const key = cityNameKey(value);
  if (!key) return null;
  return list.find((city) => cityNameKey(city.name) === key) ?? null;
}
