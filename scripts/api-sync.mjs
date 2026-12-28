// Pins the API contract: copies docs/APP/openapi.yaml from the website repository at one commit into
// openapi/openapi.yaml, records the commit in openapi/PINNED_COMMIT and regenerates the types.
// Usage: npm run api:sync -- <commit>   (BDH_WEB_REPO overrides ../bdh, as for npm run shared:check)
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

const commit = process.argv[2];
if (!commit) {
  console.error('Usage: npm run api:sync -- <commit of the website repository>');
  process.exit(1);
}
const root = path.resolve(import.meta.dirname, '..');
const repo = process.env.BDH_WEB_REPO ?? path.resolve(root, '../bdh');
const full = execFileSync('git', ['-C', repo, 'rev-parse', '--verify', `${commit}^{commit}`], { encoding: 'utf8' }).trim();
const yaml = execFileSync('git', ['-C', repo, 'show', `${full}:docs/APP/openapi.yaml`], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
writeFileSync(path.join(root, 'openapi/openapi.yaml'), yaml);
writeFileSync(path.join(root, 'openapi/PINNED_COMMIT'), `${full}\n`);
execFileSync('npm', ['run', '--silent', 'api:types'], { cwd: root, stdio: 'inherit' });
console.log(`openapi/openapi.yaml pinned at ${full}`);
