import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

import { colors, cssToken, type ColorName } from '../tokens';

const ROOT = path.resolve(__dirname, '../../..');

/** The website's tokens as the design renderer read them (docs/spec/design/src/generated/tokens.js). */
function designTokens(): Map<string, string> {
  const sandbox = { window: {} as { BDH_TOKENS?: { colors: { token: string; value: string }[] } } };
  vm.runInNewContext(readFileSync(path.join(ROOT, 'docs/spec/design/src/generated/tokens.js'), 'utf8'), sandbox);
  return new Map(sandbox.window.BDH_TOKENS!.colors.map(({ token, value }) => [token, value.toLowerCase()]));
}

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    // Tests and their sample data (product colors come from the API there) are not app code.
    if (entry.isDirectory()) return entry.name === '__tests__' || full === path.join(ROOT, 'src', 'test') ? [] : sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

describe('colour lock', () => {
  test('every app colour is the website token it names, with the same value', () => {
    const tokens = designTokens();
    for (const name of Object.keys(colors) as ColorName[]) {
      expect([name, tokens.get(cssToken[name])]).toEqual([name, colors[name]]);
    }
  });

  test('no screen or component writes a colour of its own', () => {
    const offenders = [...sourceFiles(path.join(ROOT, 'src')), ...sourceFiles(path.join(ROOT, 'app'))]
      .filter((file) => !file.endsWith(path.join('theme', 'tokens.ts')) && !file.includes(`${path.sep}shared${path.sep}`))
      .filter((file) => /#[0-9a-f]{3,8}\b|\brgba?\(/i.test(readFileSync(file, 'utf8').replace(/\/\/.*$/gm, '')))
      .map((file) => path.relative(ROOT, file));
    expect(offenders).toEqual([]);
  });
});
