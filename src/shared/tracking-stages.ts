// Vendored from bdh lib/tracking-stages.ts at faebcba: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// Where a parcel is, in the steps customers see on /track (docs/COURIER.md, "Tracking"): Booked → Picked
// up → In transit → Out for delivery → Delivered, or Returned (or Cancelled). Leopards' tracking answers
// in its own words ("Pickup Request Sent", "Arrived at Station", "Assigned to Courier", "Delivered"...);
// its document lists no set of them, so the words are read by what they say. Shared by the browser and
// the server; it imports nothing.

/** The public parcel tracking page. */
export const TRACK_PATH = '/track';

/** The tracking page, looking a parcel up at once when its tracking number is given. */
export function trackHref(trackingNumber?: string | null): string {
  return trackingNumber ? `${TRACK_PATH}?cn=${encodeURIComponent(trackingNumber)}` : TRACK_PATH;
}

export type TrackingStage = 'booked' | 'picked_up' | 'in_transit' | 'out_for_delivery' | 'delivered' | 'returned' | 'cancelled';

/** The steps of a parcel's way, in order; the last is Delivered, or Returned for a parcel coming back. */
export const TIMELINE_STEPS = [
  { stage: 'booked', label: 'Booked' },
  { stage: 'picked_up', label: 'Picked up' },
  { stage: 'in_transit', label: 'In transit' },
  { stage: 'out_for_delivery', label: 'Out for delivery' },
  { stage: 'delivered', label: 'Delivered' },
] as const satisfies readonly { stage: TrackingStage; label: string }[];

export const STAGE_LABELS: Record<TrackingStage, string> = {
  booked: 'Booked',
  picked_up: 'Picked up',
  in_transit: 'In transit',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  returned: 'Returned',
  cancelled: 'Cancelled',
};

/**
 * The step a courier status names. `delivered` is the courier adapter's own reading (lib/server/courier:
 * Leopards' "Delivered" or code DV), trusted over the words; "Delivered to warehouse / vendor" is a
 * parcel going back, not one delivered.
 */
export function stageOf(status: string | null | undefined, delivered = false): TrackingStage {
  if (delivered) return 'delivered';
  const text = (status ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return 'booked';
  if (/\bcancel/.test(text)) return 'cancelled';
  if (/\breturn|\brts\b|\bdelivered to (the )?(warehouse|vendor|shipper|origin)/.test(text)) return 'returned';
  if (/^(delivered|dv)$|\bdelivered\b/.test(text)) return 'delivered';
  if (/out for delivery|\bassigned to (courier|rider)|\bon route\b|\bwith (the )?(courier|rider)\b/.test(text)) return 'out_for_delivery';
  if (/transit|arrived|arrival|dispatch|depart|forward|reached|received at|in process|on the way|sorting|loaded/.test(text)) return 'in_transit';
  if (/pick ?up|picked|collected|received from shipper/.test(text)) return 'picked_up';
  return 'booked';
}

/** Steps run forward: a later step means the earlier ones happened. */
export function stepIndex(stage: TrackingStage): number {
  if (stage === 'returned' || stage === 'cancelled') return -1;
  return TIMELINE_STEPS.findIndex((step) => step.stage === stage);
}

/**
 * The order status a parcel's step moves the order to (lib/client/orders.ts): picked up, in transit or out
 * for delivery → On the way; delivered → Delivered (final). Booked, returned and cancelled change nothing.
 */
export function orderStatusFor(stage: TrackingStage): 'on-the-way' | 'delivered' | null {
  if (stage === 'delivered') return 'delivered';
  if (stage === 'picked_up' || stage === 'in_transit' || stage === 'out_for_delivery') return 'on-the-way';
  return null;
}
