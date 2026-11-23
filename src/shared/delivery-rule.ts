// Vendored from bdh lib/delivery-rule.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { formatCurrency } from './currency';

// How delivery by distance is described to customers (the cart, the home page's bars, the FAQ,
// llms.txt), from the settings the admin saves (lib/server/backend/delivery.ts prices it).

export interface DistanceRuleSettings {
  deliveryBaseCharge?: number | null;
  deliveryRatePerKm?: number | null;
  deliveryMinCharge?: number | null;
  /** The delivery area's radius, km from the shop. */
  deliveryMaxKm?: number | null;
}

/** "9", "12.4": kilometres as people read them. */
const km = (value: number) => String(Number(value.toFixed(1)));

/** "₨50 + ₨25 per km" (or "₨25 per km"), with " (minimum ₨70)" when there is one; null when not set up. */
export function distanceRate(settings: DistanceRuleSettings): string | null {
  if (settings.deliveryRatePerKm == null) return null;
  const base = settings.deliveryBaseCharge ?? 0;
  const rate = `${base > 0 ? `${formatCurrency(base)} + ` : ''}${formatCurrency(settings.deliveryRatePerKm)} per km`;
  const minimum = settings.deliveryMinCharge ?? 0;
  return minimum > 0 ? `${rate} (minimum ${formatCurrency(minimum)})` : rate;
}

/** "₨50 + ₨25 per km within 9 km of our shop; farther, the shop confirms the charge"; null when not set up. */
export function distanceRuleText(settings: DistanceRuleSettings): string | null {
  const rate = distanceRate(settings);
  if (!rate || settings.deliveryMaxKm == null) return null;
  return `${rate} within ${km(settings.deliveryMaxKm)} km of our shop; farther, the shop confirms the charge`;
}
