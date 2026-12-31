// Large text (NON_FUNCTIONAL "Accessibility"): Dynamic Type and font scale up to 200%. Text never opts
// out of scaling, except drawings made of letters (the logo tiles) and the count badge on the cart
// icon, whose number the tab's label also reads. Anything new needs its reason added here.
// Three kinds of text stop growing sooner, so that no word is cut (src/theme/textScale.ts, type.ts):
//   - the tab labels at 140%, as the platforms' own tab bars do, or where the widest fills its tab;
//   - the shop's name and tagline in the header (a logo), where the name fills its line;
//   - a screen's title and its hero heading at 180%, still larger than any other text.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { labelScale } from '@/components/TabBar';
import { fitScale } from '@/theme/textScale';
import { HEADING_SCALE, type } from '@/theme/type';

const ROOT = path.resolve(__dirname, '../../..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.tsx$/.test(entry.name) ? [full] : [];
  });
}

const files = [...sourceFiles(path.join(ROOT, 'src')), ...sourceFiles(path.join(ROOT, 'app'))];

function uses(pattern: RegExp): string[] {
  return files.filter((file) => pattern.test(readFileSync(file, 'utf8'))).map((file) => path.relative(ROOT, file));
}

test('only the logo tiles and the cart badge keep a fixed text size', () => {
  expect(uses(/allowFontScaling=\{false\}/).sort()).toEqual(['src/components/AppHeader.tsx', 'src/components/Logo.tsx', 'src/components/shop/AboutScreen.tsx']);
});

test('only the tab labels, the header’s logo and the big headings stop growing before 200%', () => {
  const capped = files.flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/maxFontSizeMultiplier=\{([^}]+)\}/g)].map((match) => `${path.relative(ROOT, file)} ${match[1]}`),
  );
  expect([...new Set(capped)].sort()).toEqual([
    'app/products/[slug].tsx HEADING_SCALE',
    'src/components/AppHeader.tsx HEADING_SCALE',
    'src/components/Logo.tsx most',
    'src/components/TabBar.tsx labelScale(width)',
    'src/components/home/HeroBanner.tsx HEADING_SCALE',
    'src/components/orders/OrderView.tsx HEADING_SCALE',
    'src/components/payment/PaymentScreen.tsx HEADING_SCALE',
  ]);
});

test('a big heading at its limit is still larger than any other text at 200%', () => {
  expect(type.screenTitle.fontSize * HEADING_SCALE).toBeGreaterThan(type.label.fontSize * 2);
  expect(type.hero.fontSize * HEADING_SCALE).toBeGreaterThan(type.section.fontSize * 2);
});

test('text with a fixed place grows until its widest words fill it, never past its limit, and never shrinks', () => {
  expect(fitScale(174, 156, 2)).toBeCloseTo(1.115, 3);
  expect(fitScale(1000, 156, 2)).toBe(2);
  expect(fitScale(100, 156, 2)).toBe(1);
  expect([320, 360, 412].map((width) => Math.round(labelScale(width) * 100))).toEqual([104, 117, 135]);
  expect(labelScale(600)).toBe(1.4);
});
