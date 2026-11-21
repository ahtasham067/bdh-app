// Vendored from bdh lib/brand-strip.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// The home page's brand strip (components/home/brand-strip.tsx): the brands with products on sale as
// chips, the first few by screen width, then one "+N more" chip to /brands for the rest. Which chips
// show at a width is decided by CSS alone (the server renders the same list for every screen), so the
// numbers below are the one rule both the component and its tests read.

import type { BrandSummary } from '@/lib/brands';

/** How many brand chips show from each width up (Tailwind's md, lg and xl breakpoints). */
export const BRAND_STRIP_TIERS = [
  { name: 'phone', minWidth: 0, shown: 4 },
  { name: 'tablet', minWidth: 768, shown: 6 },
  { name: 'laptop', minWidth: 1024, shown: 8 },
  { name: 'desktop', minWidth: 1280, shown: 10 },
] as const;

export type BrandStripTier = (typeof BRAND_STRIP_TIERS)[number]['name'];

/** The most chips any screen shows: the strip renders no more than these. */
export const BRAND_STRIP_MAX = Math.max(...BRAND_STRIP_TIERS.map((tier) => tier.shown));

/**
 * The brands the strip offers: those with products on sale and switched on (the API leaves switched-off
 * ones out for customers already), most products first, then by name.
 */
export function stripBrands(brands: BrandSummary[] | null | undefined): BrandSummary[] {
  return (brands ?? [])
    .filter((brand) => brand.productCount > 0 && brand.active !== false)
    .sort((a, b) => b.productCount - a.productCount || a.name.localeCompare(b.name));
}

/** For each width, how many chips show and how many wait behind "+N more" (0: no such chip). */
export function brandStripPlan(total: number): { tier: BrandStripTier; minWidth: number; shown: number; more: number }[] {
  const count = Math.max(0, Math.floor(total));
  return BRAND_STRIP_TIERS.map((tier) => {
    const shown = Math.min(count, tier.shown);
    return { tier: tier.name, minWidth: tier.minWidth, shown, more: count - shown };
  });
}

/** The first tier that shows the chip at `index` (0-based); null past every tier. */
export function tierShowing(index: number): BrandStripTier | null {
  return BRAND_STRIP_TIERS.find((tier) => index < tier.shown)?.name ?? null;
}

/** The overflow chip's text ("+11 more") and accessible name ("View all 11 more brands"). */
export function overflowLabel(more: number): { text: string; ariaLabel: string } {
  return { text: `+${more} more`, ariaLabel: more === 1 ? 'View 1 more brand' : `View all ${more} more brands` };
}
