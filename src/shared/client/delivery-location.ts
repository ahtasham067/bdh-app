// Vendored from bdh lib/client/delivery-location.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// The delivery pin in the browser: the device's location (GPS), messages about it, the last pin
// remembered on this device, a location typed as "lat, lng" or pasted as a Google Maps link, and
// Google Maps links for the rider. The server alone turns a pin into a road distance and a charge
// (lib/server/backend/delivery.ts).

export interface LatLng {
  lat: number;
  lng: number;
}

export const LOCATION_MESSAGES = {
  unsupported: "Your browser can't share your location. Drag the pin or tap the map to set it.",
  denied: 'Location permission is off. Drag the pin or tap the map to set your location, or allow location for this site in your browser.',
  unavailable: "We couldn't find your location. Drag the pin or tap the map to set it.",
  timeout: 'Finding your location took too long. Try again, or drag the pin on the map.',
} as const;

export type LocateFailure = keyof typeof LOCATION_MESSAGES;

/** The same failures when the map couldn't load: the location is typed below instead. */
export const NO_MAP_LOCATION_MESSAGES: Record<LocateFailure, string> = {
  unsupported: "Your browser can't share your location. Enter your location below.",
  denied: 'Location permission is off. Enter your location below, or allow location for this site in your browser.',
  unavailable: "We couldn't find your location. Enter your location below.",
  timeout: 'Finding your location took too long. Try again, or enter your location below.',
};

export type LocateResult = { ok: true; location: LatLng; accuracy: number } | { ok: false; reason: LocateFailure; message: string };

const failure = (reason: LocateFailure): LocateResult => ({ ok: false, reason, message: LOCATION_MESSAGES[reason] });

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

/** The device's position, once, as a result to show rather than an error to catch. */
export function currentPosition(
  geolocation: Geolocation | undefined = typeof navigator === 'undefined' ? undefined : navigator.geolocation,
  timeout = 15_000,
): Promise<LocateResult> {
  if (!geolocation) return Promise.resolve(failure('unsupported'));
  return new Promise((resolve) => {
    geolocation.getCurrentPosition(
      (position) =>
        resolve({
          ok: true,
          location: { lat: round6(position.coords.latitude), lng: round6(position.coords.longitude) },
          accuracy: position.coords.accuracy,
        }),
      (error) => resolve(failure(error.code === 1 ? 'denied' : error.code === 3 ? 'timeout' : 'unavailable')),
      { enableHighAccuracy: true, timeout, maximumAge: 60_000 },
    );
  });
}

/** Beyond this accuracy (metres) a GPS position is too rough to price delivery by; it isn't used. */
export const ROUGH_ACCURACY_M = 1000;

export const isRoughAccuracy = (meters: number) => Number.isFinite(meters) && meters > ROUGH_ACCURACY_M;

/** What a position's accuracy (in metres) means for the pin; without the map, the location is typed instead. */
export function accuracyNote(meters: number, map = true): string {
  if (!Number.isFinite(meters) || meters <= 100) return `Location found (accurate to about ${Math.max(1, Math.round(meters || 0))} m).`;
  if (meters <= ROUGH_ACCURACY_M) {
    const approximate = `Your location is approximate (about ${Math.round(meters)} m).`;
    return map ? `${approximate} Please drag the pin to your door.` : `${approximate} If it isn't your door, enter your location below.`;
  }
  const rough = `Your device gave only a rough location (about ${formatKm(meters / 1000)} km), so we didn't use it.`;
  return map ? `${rough} Please place the pin on your door on the map, or enter your location below.` : `${rough} Please enter your location below.`;
}

/** "9", "12.4": kilometres as people read them. */
export const formatKm = (km: number) => String(Number(km.toFixed(1)));

/** "30.651159, 73.1114" (or with a space only), as Google Maps copies it; null when it isn't a point. */
export function parseCoordinates(text: string): LatLng | null {
  const match = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(text);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat: round6(lat), lng: round6(lng) };
}

const LINK_MESSAGES = {
  short: "Short links (maps.app.goo.gl) can't be read here. Open the link, then copy the coordinates (or the full link from the address bar) and paste them.",
  invalid: 'Enter the location as "latitude, longitude" (for example 30.651159, 73.1114) or paste a Google Maps link.',
} as const;
export { LINK_MESSAGES };

/** A point in a Google Maps link: "@lat,lng", "!3dlat!4dlng", or a q / query / ll / destination / center parameter. */
function pointInLink(text: string): LatLng | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  for (const name of ['q', 'query', 'll', 'destination', 'center']) {
    const point = url.searchParams.get(name) && parseCoordinates(url.searchParams.get(name) as string);
    if (point) return point;
  }
  const place = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(url.href);
  if (place) return parseCoordinates(`${place[1]},${place[2]}`);
  const at = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(decodeURIComponent(url.pathname));
  return at ? parseCoordinates(`${at[1]},${at[2]}`) : null;
}

/** A location typed as coordinates or pasted as a Google Maps link, or what is wrong with it. */
export function parseLocationText(text: string): { ok: true; point: LatLng } | { ok: false; message: string } {
  const point = parseCoordinates(text) ?? pointInLink(text);
  if (point) return { ok: true, point };
  if (/(maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(text)) return { ok: false, message: LINK_MESSAGES.short };
  return { ok: false, message: LINK_MESSAGES.invalid };
}

export const formatCoordinates = (point: LatLng) => `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`;

/** The pin in Google Maps (for the rider). */
export const googleMapsUrl = (point: LatLng) => `https://www.google.com/maps/search/?api=1&query=${point.lat},${point.lng}`;

/** Directions from the shop to the pin by motorbike. */
export const directionsUrl = (from: LatLng, to: LatLng) =>
  `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=two-wheeler`;

/** The last pin used on this device under `key`; null when there is none or storage is unavailable. */
export function recallPin(key: string): LatLng | null {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<LatLng> | null;
    if (parsed && typeof parsed.lat === 'number' && typeof parsed.lng === 'number' && Math.abs(parsed.lat) <= 90 && Math.abs(parsed.lng) <= 180) {
      return { lat: parsed.lat, lng: parsed.lng };
    }
  } catch {
    // Private windows and blocked storage: nothing remembered.
  }
  return null;
}

export function rememberPin(key: string, point: LatLng | null): void {
  try {
    if (point) localStorage.setItem(key, JSON.stringify(point));
    else localStorage.removeItem(key);
  } catch {
    // Not remembered; the pin still works for this visit.
  }
}
