// The API's address is for API calls only: the website's pages and shared links go through siteUrl()
// (src/navigation/links.ts), so the API can move to its own host (`api.<domain>`).
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../../..');
const ALLOWED = ['src/api/client.ts', 'src/api/http.ts', 'src/auth/session.ts', 'src/config/env.ts', 'src/observability/devTools.ts'];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

test('only the API layer reads the API’s address', () => {
  const readers = [...sourceFiles(path.join(ROOT, 'src')), ...sourceFiles(path.join(ROOT, 'app'))]
    .filter((file) => /\bapiBaseUrl\b/.test(readFileSync(file, 'utf8')))
    .map((file) => path.relative(ROOT, file).split(path.sep).join('/'))
    .sort();
  expect(readers).toEqual(ALLOWED);
});
