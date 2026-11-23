// Vendored from bdh lib/client/__tests__/delivery-location.test.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import {
  accuracyNote,
  currentPosition,
  directionsUrl,
  formatCoordinates,
  googleMapsUrl,
  isRoughAccuracy,
  LINK_MESSAGES,
  LOCATION_MESSAGES,
  NO_MAP_LOCATION_MESSAGES,
  parseCoordinates,
  parseLocationText,
  recallPin,
  rememberPin,
} from '../delivery-location';

const geolocation = (outcome: { position?: { latitude: number; longitude: number; accuracy: number }; error?: number }) =>
  ({
    getCurrentPosition: (success: PositionCallback, failure: PositionErrorCallback) => {
      if (outcome.position) success({ coords: outcome.position } as unknown as GeolocationPosition);
      else failure({ code: outcome.error } as GeolocationPositionError);
    },
  }) as unknown as Geolocation;

describe('currentPosition', () => {
  test('a position, rounded to 6 decimals, with its accuracy', async () => {
    expect(await currentPosition(geolocation({ position: { latitude: 30.123456789, longitude: 73.1, accuracy: 12 } }))).toEqual({
      ok: true,
      location: { lat: 30.123457, lng: 73.1 },
      accuracy: 12,
    });
  });

  test('each failure has a message that says what to do instead', async () => {
    expect(await currentPosition(undefined)).toEqual({ ok: false, reason: 'unsupported', message: LOCATION_MESSAGES.unsupported });
    expect(await currentPosition(geolocation({ error: 1 }))).toEqual({ ok: false, reason: 'denied', message: LOCATION_MESSAGES.denied });
    expect(await currentPosition(geolocation({ error: 2 }))).toEqual({ ok: false, reason: 'unavailable', message: LOCATION_MESSAGES.unavailable });
    expect(await currentPosition(geolocation({ error: 3 }))).toEqual({ ok: false, reason: 'timeout', message: LOCATION_MESSAGES.timeout });
  });

  test('without the map, no failure asks for the pin: the location is typed below', () => {
    for (const message of Object.values(NO_MAP_LOCATION_MESSAGES)) {
      expect(message).not.toMatch(/pin|map/i);
      expect(message).toMatch(/enter your location below/i);
    }
  });
});

test('accuracy: precise, approximate, rough', () => {
  expect(accuracyNote(18.4)).toBe('Location found (accurate to about 18 m).');
  expect(accuracyNote(450)).toBe('Your location is approximate (about 450 m). Please drag the pin to your door.');
  expect(accuracyNote(2400)).toBe(
    "Your device gave only a rough location (about 2.4 km), so we didn't use it. Please place the pin on your door on the map, or enter your location below.",
  );
  expect(accuracyNote(450, false)).toBe("Your location is approximate (about 450 m). If it isn't your door, enter your location below.");
  expect(accuracyNote(2400, false)).toBe("Your device gave only a rough location (about 2.4 km), so we didn't use it. Please enter your location below.");
  expect([isRoughAccuracy(1000), isRoughAccuracy(1001), isRoughAccuracy(Number.NaN)]).toEqual([false, true, false]);
});

test('a location typed as coordinates or pasted as a Google Maps link', () => {
  const point = { lat: 30.67661, lng: 73.08233 };
  for (const text of [
    '30.67661, 73.08233',
    'https://www.google.com/maps/@30.67661,73.08233,17z',
    'https://www.google.com/maps/place/Farid+Town/@30.6700,73.0800,15z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d30.67661!4d73.08233',
    'https://www.google.com/maps/search/?api=1&query=30.67661,73.08233',
    'https://maps.google.com/?q=30.67661,73.08233',
    'https://www.google.com/maps/dir/?api=1&destination=30.67661%2C73.08233',
  ]) {
    expect(parseLocationText(text)).toEqual({ ok: true, point });
  }
  expect(parseLocationText('https://maps.app.goo.gl/AbC123')).toEqual({ ok: false, message: LINK_MESSAGES.short });
  for (const bad of ['', 'Farid Town', 'https://www.google.com/maps', '95, 73']) {
    expect(parseLocationText(bad)).toEqual({ ok: false, message: LINK_MESSAGES.invalid });
  }
});

test('coordinates as Google Maps copies them', () => {
  expect(parseCoordinates('30.6511587, 73.1114003')).toEqual({ lat: 30.651159, lng: 73.1114 });
  expect(parseCoordinates(' 30.65 73.14 ')).toEqual({ lat: 30.65, lng: 73.14 });
  for (const bad of ['', '30.65', 'abc, def', '95, 73', '30, 190', '30.65; 73.14']) expect(parseCoordinates(bad)).toBeNull();
  expect(formatCoordinates({ lat: 30.65, lng: 73.1 })).toBe('30.650000, 73.100000');
});

test('Google Maps links for the rider', () => {
  expect(googleMapsUrl({ lat: 30.67, lng: 73.08 })).toBe('https://www.google.com/maps/search/?api=1&query=30.67,73.08');
  expect(directionsUrl({ lat: 30.65, lng: 73.14 }, { lat: 30.67, lng: 73.08 })).toBe(
    'https://www.google.com/maps/dir/?api=1&origin=30.65,73.14&destination=30.67,73.08&travelmode=two-wheeler',
  );
});

describe('the remembered pin', () => {
  afterEach(() => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  test('is kept and read back, and forgotten', () => {
    const store = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    };
    expect(recallPin('pin')).toBeNull();
    rememberPin('pin', { lat: 30.6, lng: 73.1 });
    expect(recallPin('pin')).toEqual({ lat: 30.6, lng: 73.1 });
    store.set('pin', '{"lat": 200, "lng": 1}');
    expect(recallPin('pin')).toBeNull();
    rememberPin('pin', null);
    expect(store.has('pin')).toBe(false);
  });

  test('blocked storage is no error', () => {
    const throwing = () => {
      throw new Error('blocked');
    };
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: throwing, setItem: throwing, removeItem: throwing };
    expect(recallPin('pin')).toBeNull();
    expect(() => rememberPin('pin', { lat: 1, lng: 2 })).not.toThrow();
  });
});
