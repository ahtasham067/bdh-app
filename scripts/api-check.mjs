// Fails when src/api/schema.d.ts is not what openapi-typescript generates from the pinned
// openapi/openapi.yaml (CI runs it). Fix with `npm run api:types`.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const dir = mkdtempSync(path.join(tmpdir(), 'bdh-api-check-'));
try {
  const out = path.join(dir, 'schema.d.ts');
  execFileSync(path.join(root, 'node_modules/.bin/openapi-typescript'), ['openapi/openapi.yaml', '-o', out], { cwd: root, stdio: 'pipe' });
  if (readFileSync(out, 'utf8') !== readFileSync(path.join(root, 'src/api/schema.d.ts'), 'utf8')) {
    console.error('src/api/schema.d.ts is out of date with openapi/openapi.yaml. Run: npm run api:types');
    process.exit(1);
  }
  console.log('src/api/schema.d.ts matches openapi/openapi.yaml');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
