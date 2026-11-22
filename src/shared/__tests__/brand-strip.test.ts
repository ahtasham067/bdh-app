// Vendored from bdh lib/__tests__/brand-strip.test.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { BRAND_STRIP_MAX, BRAND_STRIP_TIERS, brandStripPlan, overflowLabel, stripBrands, tierShowing } from '@/lib/brand-strip';
import type { BrandSummary } from '@/lib/brands';

const brand = (id: number, name: string, productCount: number, extra: Partial<BrandSummary> = {}): BrandSummary => ({
  id,
  name,
  slug: name.toLowerCase(),
  description: null,
  productCount,
  ...extra,
});

describe('the brands the strip offers', () => {
  it('leaves out brands without products and switched-off ones', () => {
    const listed = stripBrands([brand(1, 'Piano', 0), brand(2, 'Dollar', 3), brand(3, 'Off', 5, { active: false }), brand(4, 'Uni', 1, { active: true })]);
    expect(listed.map((entry) => entry.name)).toEqual(['Dollar', 'Uni']);
  });

  it('puts the brands with the most products first, then by name', () => {
    const listed = stripBrands([brand(1, 'Zebra', 2), brand(2, 'Alpha', 2), brand(3, 'Dollar', 9)]);
    expect(listed.map((entry) => entry.name)).toEqual(['Dollar', 'Alpha', 'Zebra']);
  });

  it('is empty without brands, or when they could not be loaded', () => {
    expect(stripBrands([])).toEqual([]);
    expect(stripBrands(null)).toEqual([]);
    expect(stripBrands(undefined)).toEqual([]);
  });

  it('does not reorder the list it is given', () => {
    const brands = [brand(1, 'Zebra', 1), brand(2, 'Alpha', 5)];
    stripBrands(brands);
    expect(brands.map((entry) => entry.name)).toEqual(['Zebra', 'Alpha']);
  });
});

describe('chips per width', () => {
  it('shows 4 on phones, 6 from 768, 8 from 1024 and 10 from 1280', () => {
    expect(BRAND_STRIP_TIERS.map((tier) => [tier.minWidth, tier.shown])).toEqual([
      [0, 4],
      [768, 6],
      [1024, 8],
      [1280, 10],
    ]);
    expect(BRAND_STRIP_MAX).toBe(10);
  });

  // [brands, [shown, more] on phone, tablet, laptop, desktop]
  const cases: [number, [number, number][]][] = [
    [
      0,
      [
        [0, 0],
        [0, 0],
        [0, 0],
        [0, 0],
      ],
    ],
    [
      1,
      [
        [1, 0],
        [1, 0],
        [1, 0],
        [1, 0],
      ],
    ],
    [
      3,
      [
        [3, 0],
        [3, 0],
        [3, 0],
        [3, 0],
      ],
    ],
    [
      8,
      [
        [4, 4],
        [6, 2],
        [8, 0],
        [8, 0],
      ],
    ],
    [
      12,
      [
        [4, 8],
        [6, 6],
        [8, 4],
        [10, 2],
      ],
    ],
    [
      100,
      [
        [4, 96],
        [6, 94],
        [8, 92],
        [10, 90],
      ],
    ],
  ];
  it.each(cases)('%i brands', (total, expected) => {
    expect(brandStripPlan(total).map((tier) => [tier.shown, tier.more])).toEqual(expected);
  });

  it('never counts fewer than none', () => {
    expect(brandStripPlan(-3).every((tier) => tier.shown === 0 && tier.more === 0)).toBe(true);
  });

  it('knows from which width each chip shows', () => {
    expect([0, 3, 4, 5, 6, 7, 8, 9, 10].map(tierShowing)).toEqual(['phone', 'phone', 'tablet', 'tablet', 'laptop', 'laptop', 'desktop', 'desktop', null]);
  });
});

describe('the overflow chip', () => {
  it('says how many more and names them for screen readers', () => {
    expect(overflowLabel(11)).toEqual({ text: '+11 more', ariaLabel: 'View all 11 more brands' });
    expect(overflowLabel(1)).toEqual({ text: '+1 more', ariaLabel: 'View 1 more brand' });
  });
});
