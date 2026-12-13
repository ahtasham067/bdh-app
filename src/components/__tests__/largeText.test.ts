// Large text (NON_FUNCTIONAL "Accessibility"): Dynamic Type and font scale up to 200%. Text never opts
// out of scaling, except drawings made of letters (the logo tiles) and the count badge on the cart
// icon, whose number the tab's label also reads; and the tab labels stop at 140%, as the platforms'
// own tab bars do. Anything new needs its reason added here.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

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

test('only the tab labels cap their scaling (at 140%); nothing caps below 200%', () => {
  const capped = files.flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/maxFontSizeMultiplier=\{([\d.]+)\}/g)]
      .filter((match) => Number(match[1]) < 2)
      .map((match) => `${path.relative(ROOT, file)} ${match[1]}`),
  );
  expect(capped).toEqual(['src/components/TabBar.tsx 1.4']);
});
