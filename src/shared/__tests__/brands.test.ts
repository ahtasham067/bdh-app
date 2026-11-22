// Vendored from bdh lib/__tests__/brands.test.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { brandCategoryPath, brandPath, brandSlug } from '@/lib/brands';

describe('brandSlug', () => {
  it('makes a lowercase, dashed slug of plain names', () => {
    expect(brandSlug('Dollar')).toBe('dollar');
    expect(brandSlug('Dollar Pens')).toBe('dollar-pens');
    expect(brandSlug('  Faber-Castell  ')).toBe('faber-castell');
  });

  it('drops apostrophes and reads & as "and"', () => {
    expect(brandSlug("Dollar's")).toBe('dollars');
    expect(brandSlug('Dollar’s Best')).toBe('dollars-best');
    expect(brandSlug('M&G')).toBe('m-and-g');
    expect(brandSlug('Pens & Paper')).toBe('pens-and-paper');
  });

  it('drops accents and other punctuation', () => {
    expect(brandSlug('Café Crème')).toBe('cafe-creme');
    expect(brandSlug('Pilot (Japan) / Co.')).toBe('pilot-japan-co');
    expect(brandSlug('100% Art')).toBe('100-art');
  });

  it('keeps letters of other scripts', () => {
    expect(brandSlug('قلم ہاؤس')).toBe('قلم-ہاؤس');
  });

  it('falls back to "brand" when nothing is left', () => {
    expect(brandSlug('!!!')).toBe('brand');
    expect(brandSlug('')).toBe('brand');
  });

  it('fits the slug column (100 characters) without a trailing dash', () => {
    const slug = brandSlug('&'.repeat(80));
    expect(slug.length).toBeLessThanOrEqual(100);
    expect(slug.endsWith('-')).toBe(false);
    expect(slug).toMatch(/^[^/\s]{1,100}$/);
  });
});

describe('brand paths', () => {
  it('encodes the slug in the page address', () => {
    expect(brandPath('dollar')).toBe('/brands/dollar');
    expect(brandPath('قلم')).toBe(`/brands/${encodeURIComponent('قلم')}`);
  });

  it('links a brand narrowed to one of its categories', () => {
    expect(brandCategoryPath('dollar', 'Pens & Markers')).toBe('/brands/dollar?category=Pens%20%26%20Markers');
  });
});
