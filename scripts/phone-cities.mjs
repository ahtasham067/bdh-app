// Loads the real Leopards cities into the website's local test stack, so that checkout offers Delivery.
// `npm run phone` runs it at every start; `npm run phone:cities` runs it again while the stack is up.
//
// It is the website's own "Update Leopards cities" (syncCourierCities in lib/server/backend/courier-cities.ts
// with the LeopardsProvider), run here rather than through the stack's admin API: the test stack has a mock
// courier and no Leopards key, on purpose, so its button would save the mock's cities. The real list is saved
// where the stack reads its cities (provider "mock"); the stack still can't book a parcel at Leopards.
// The only call made is the read-only getAllCities. The key and password come from the website's .env.local,
// never from the shell, and are never printed. The last line of the output is the result, as JSON.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';

import { API_PORT } from './lan.mjs';
import { citiesMessage } from './phone-lib.cjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const WEBSITE = path.resolve(ROOT, process.env.BDH_WEBSITE_DIR || '../bdh');
/** The courier name the test stack reads its cities under (the website's cityListProvider). */
const STACK_PROVIDER = 'mock';

const isFile = (file) => existsSync(file) && statSync(file).isFile();

// The website's modules are written for its bundler: "@/..." paths, no file extensions, "server-only".
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'server-only') return { url: 'data:text/javascript,', shortCircuit: true };
    let base = null;
    if (specifier.startsWith('@/')) base = path.join(WEBSITE, specifier.slice(2));
    else if (/^\.\.?\//.test(specifier) && context.parentURL?.startsWith('file:')) {
      base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    }
    const file = base && [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')].find(isFile);
    return file ? next(pathToFileURL(file).href, context) : next(specifier, context);
  },
});

const website = (file) => import(pathToFileURL(path.join(WEBSITE, file)).href);

/** The local Supabase of the website, for its data code. Anything but this computer is refused. */
function useLocalSupabase() {
  const status = spawnSync('supabase', ['status', '-o', 'json'], { cwd: WEBSITE, encoding: 'utf8' });
  if (status.status !== 0) return false;
  const { API_URL, SECRET_KEY } = JSON.parse(status.stdout);
  if (!['127.0.0.1', 'localhost'].includes(new URL(API_URL).hostname)) return false;
  process.env.SUPABASE_URL = API_URL;
  process.env.SUPABASE_SECRET_KEY = SECRET_KEY;
  return true;
}

/** How many cities the running stack offers now: a failed refresh keeps the ones saved before. */
async function citiesOffered() {
  try {
    const response = await fetch(`http://127.0.0.1:${API_PORT}/api/cities`, { signal: AbortSignal.timeout(5000) });
    return (await response.json()).cities.length;
  } catch {
    return 0;
  }
}

async function sync() {
  const envFile = path.join(WEBSITE, '.env.local');
  const env = existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {};
  const { LeopardsProvider, leopardsSetup } = await website('lib/server/courier/leopards.ts');
  const setup = leopardsSetup(env);
  if (!setup.ok) return { ok: false, kind: setup.kind, message: setup.message };
  if (!useLocalSupabase()) return { ok: false, kind: 'supabase', message: 'The local Supabase does not answer.' };

  const leopards = new LeopardsProvider(setup.config);
  const { syncCourierCities } = await website('lib/server/backend/courier-cities.ts');
  let kind = 'other';
  const result = await syncCourierCities({
    name: STACK_PROVIDER,
    cities: () =>
      leopards.cities().catch((error) => {
        kind = error?.kind ?? kind;
        throw error;
      }),
  });
  if (result.ok) return { ok: true, count: result.count };
  // Leopards' own words may be in it: never the key or the password, should it repeat them.
  const { apiKey, apiPassword } = setup.config;
  return { ok: false, kind, message: result.error.replaceAll(apiKey, '[hidden]').replaceAll(apiPassword, '[hidden]') };
}

const result = await sync().catch((error) => ({
  ok: false,
  kind: 'code',
  // The code or class only: a message could hold anything.
  message: `The website's city code could not be run (${error?.code ?? error?.name ?? 'error'}).`,
}));
if (!result.ok) result.saved = await citiesOffered();
if (process.argv.includes('--json')) console.log(JSON.stringify(result));
else console.log(citiesMessage(result, path.join(WEBSITE, '.env.local')));
process.exitCode = result.ok ? 0 : 1;
