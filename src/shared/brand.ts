// Vendored from bdh lib/brand.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// The shop's name, the one place it is written: the logo, the footer, page titles, emails, the
// installable app and the admin read it from here.

export const BRAND = {
  /** The shop's full name. */
  name: 'Bharawan Di Hatti',
  /** The short name: browser tabs (" | BDH"), the app name. */
  shortName: 'BDH',
  /** The line under the name in the logo. */
  tagline: 'Kids, Toys & Stationery',
  /** The letters on the logo tile (and on the app icons, lib/logo-mark.ts). */
  mark: 'BDH',
} as const;

/** Who built the website: the credit at the very bottom of the footer (components/ink/footer.tsx). */
export const SITE_CREDIT = {
  name: 'agentix.website',
  url: 'https://agentix.website',
  phoneDisplay: '0302 5889452',
  phoneHref: 'tel:+923025889452',
} as const;
