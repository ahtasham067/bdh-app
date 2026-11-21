// Vendored from bdh lib/store-contact.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

/**
 * The store's contact details and outlets: the one place they are written. The header, footer,
 * contact page, checkout, product page and structured data all read them from here. The opening hours
 * are the admin's (Store → Store hours, lib/store-hours.ts).
 *
 * TODO(BDH): the outlets' street addresses, until they are known.
 */

/** TODO(BDH): the shop's map pin. A placeholder in the centre of Sahiwal until then. */
const PIN = { lat: 30.6682, lng: 73.1114 } as const;

const mapsSearch = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

/** The shop on Google Maps: a search for it (its listings), until the listing's own link is known. */
const MAPS_SEARCH = mapsSearch('Bharawan Di Hatti Sahiwal');

export interface StoreOutlet {
  /** "Outlet 1". */
  name: string;
  /** The bazaar it is in, the branch's name on the site: "Urdu Bazar". */
  area: string;
  /** Its pin on Google Maps (the footer's "Our locations" and the outlet cards open it in a new tab). */
  mapsUrl: string;
}

/**
 * The shop's three branches, all in Sahiwal: edit them here, and the footer's "Our locations", the
 * outlet cards (home and contact pages), the FAQ, llms.txt and the structured data follow.
 * TODO(BDH): each outlet's street address.
 */
export const STORE_OUTLETS: readonly StoreOutlet[] = [
  { name: 'Outlet 1', area: 'Urdu Bazar', mapsUrl: 'https://www.google.com/maps?q=30.663578033447266,73.1095962524414&z=17&hl=en' },
  { name: 'Outlet 2', area: 'Pakpattan Bazar', mapsUrl: 'https://www.google.com/maps?q=30.663490295410156,73.10984802246094&z=17&hl=en' },
  { name: 'Outlet 3', area: 'Sadar Bazar', mapsUrl: 'https://www.google.com/maps?q=30.66405487060547,73.10975646972656&z=17&hl=en' },
];

/** "Outlet 1, Urdu Bazar": one outlet in a line. */
export const outletLine = (outlet: StoreOutlet) => `${outlet.name}, ${outlet.area}`;

/** "Urdu Bazar, Pakpattan Bazar and Sadar Bazar": where the outlets are, in a sentence. */
export function outletAreas(): string {
  const areas = STORE_OUTLETS.map((outlet) => outlet.area);
  return areas.length > 1 ? `${areas.slice(0, -1).join(', ')} and ${areas[areas.length - 1]}` : areas.join('');
}

export const STORE_CONTACT = {
  // The shop's phone and WhatsApp number (display, tel: link and wa.me link).
  phoneDisplay: '0326 7888 628',
  phoneHref: 'tel:+923267888628',
  whatsappUrl: 'https://wa.me/923267888628',
  /** Directions to the shop: its listings on Google Maps (three outlets). */
  directionsUrl: MAPS_SEARCH,
  /** The Google review link (Google Business Profile → Ask for reviews): the footer's "Rate us on Google". */
  reviewUrl: 'https://g.page/r/CUFxwfNsrocQEAE/review',
  /** The shop's Google Maps listing, for the structured data's sameAs. */
  mapsUrl: MAPS_SEARCH,
  shortAddress: 'Sahiwal, Punjab',
  /** The outlets (STORE_OUTLETS). */
  outlets: STORE_OUTLETS,
} as const;

/** The shop's map pin: where delivery maps open until Settings hold the shop's location, and the structured data's geo. */
export const STORE_PIN = PIN;
