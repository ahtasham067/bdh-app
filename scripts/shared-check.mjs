// Compares every vendored file (a header "// Vendored from bdh <path> at <commit>") with its source
// in the website repo at that commit, and lists the ones that differ. The website repo is read with
// `git show` only. Usage: npm run shared:check   (BDH_WEB_REPO overrides ../bdh)
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const repo = process.env.BDH_WEB_REPO ?? path.resolve(root, '../bdh');
const HEADER = /^\/\/ Vendored from bdh (\S+) at ([0-9a-f]{7,40}):.*\n\/\/ .*\n\n/;

function* files(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* files(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) yield full;
  }
}

let checked = 0;
const different = [];
for (const file of files(path.join(root, 'src'))) {
  const text = readFileSync(file, 'utf8');
  const match = HEADER.exec(text);
  if (!match) continue;
  const [header, source, commit] = match;
  const original = execFileSync('git', ['-C', repo, 'show', `${commit}:${source}`], { encoding: 'utf8' });
  checked += 1;
  if (text.slice(header.length) !== original) different.push(`${path.relative(root, file)} (bdh ${source} at ${commit})`);
}
if (different.length > 0) {
  console.error(`Vendored files that differ from their source:\n${different.map((line) => `  ${line}`).join('\n')}`);
  process.exit(1);
}
console.log(`${checked} vendored files match their source.`);
