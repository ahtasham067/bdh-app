// Runs the Maestro flows that need the website's local test stack (tag `stack`; README "Maestro flows"),
// one `maestro test` per flow, each after its set-up from this computer: the stack's data reset
// (POST /reset on its control server), and the courier's test cities given to the flows tagged `cities`
// and taken away for the others. Maestro's own scripts don't make these calls, as its docs don't say
// whether they run on the computer or on the phone.
//
//   npm run e2e:flows                    every stack flow but the offline ones
//   npm run e2e:flows -- --dev           on a development build: opens the JavaScript from Metro first
//   npm run e2e:flows -- --offline       the offline flows too (an emulator, or a phone on a cable)
//   npm run e2e:flows -- --flow browse   one flow (or more, each with --flow)
//   npm run e2e:flows -- --no-reset      no control server: only the flows that change no data
//
// CONTROL_URL is the control server (default http://127.0.0.1:4012). Every variable of
// maestro/stack.json "env" is passed to every flow, empty when unused, so a flow never meets one that
// isn't defined.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAllDocuments } from 'yaml';

import { lanAddress, METRO_PORT } from './lan.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FLOWS = join(ROOT, 'maestro');
const stack = JSON.parse(readFileSync(join(ROOT, 'maestro', 'stack.json'), 'utf8'));
const CONTROL_URL = (process.env.CONTROL_URL || 'http://127.0.0.1:4012').replace(/\/$/, '');

const args = process.argv.slice(2);
const option = (name) => args.includes(name);
const named = args.flatMap((arg, at) => (arg === '--flow' && args[at + 1] ? [args[at + 1].replace(/\.yaml$/, '')] : []));
const known = new Set(['--dev', '--offline', '--no-reset', '--flow', ...named]);
const unknown = args.filter((arg) => !known.has(arg));
if (unknown.length > 0) {
  console.error(`Unknown option: ${unknown.join(' ')}. See the top of scripts/e2e-flows.mjs.`);
  process.exit(2);
}
const reset = !option('--no-reset');

const env = Object.fromEntries(stack.env.map((name) => [name, '']));
if (option('--dev')) {
  const lan = lanAddress();
  if (!lan) {
    console.error('No Wi-Fi or Ethernet address found for Metro.');
    process.exit(1);
  }
  env.METRO_URL = `http://${lan.address}:${METRO_PORT}`;
}

/** The flows at the top of maestro/, with their tags. */
const flows = readdirSync(FLOWS)
  .filter((file) => file.endsWith('.yaml') && file !== 'config.yaml')
  .sort()
  .map((file) => {
    const [config] = parseAllDocuments(readFileSync(join(FLOWS, file), 'utf8'));
    return { name: file.replace(/\.yaml$/, ''), file, tags: config.toJS()?.tags ?? [] };
  })
  .filter((flow) => flow.tags.includes('stack'));

for (const name of named) {
  if (!flows.some((flow) => flow.name === name)) {
    console.error(`No stack flow maestro/${name}.yaml.`);
    process.exit(2);
  }
}
const chosen = flows.filter((flow) => {
  if (named.length > 0) return named.includes(flow.name);
  if (flow.tags.includes('offline') && !option('--offline')) return false;
  return true;
});
const needsControl = chosen.filter((flow) => flow.tags.includes('writes') || flow.tags.includes('cities'));
if (!reset && needsControl.length > 0) {
  if (named.length > 0) {
    console.error(`--no-reset: these flows change the stack's data, so they need its reset: ${needsControl.map((flow) => flow.name).join(', ')}.`);
    process.exit(2);
  }
  console.log(`--no-reset: leaving out the flows that change the stack's data: ${needsControl.map((flow) => flow.name).join(', ')}.`);
}
const run = reset ? chosen : chosen.filter((flow) => !needsControl.includes(flow));

async function control(path, body) {
  let response;
  try {
    response = await fetch(`${CONTROL_URL}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  } catch (error) {
    throw new Error(`the test stack's control server didn't answer at ${CONTROL_URL} (${error.cause?.code ?? error.message})`);
  }
  if (!response.ok) throw new Error(`the control server answered ${response.status} to POST ${path}: ${await response.text()}`);
}

const which = spawnSync('maestro', ['--version'], { encoding: 'utf8' });
if (which.error) {
  console.error('Maestro is not installed: see README "Maestro flows".');
  process.exit(1);
}

const results = [];
for (const flow of run) {
  if (reset) {
    try {
      await control('/reset');
      if (flow.tags.includes('cities')) await control('/courier-cities', { cities: stack.cities });
      else await control('/courier-cities/clear');
    } catch (error) {
      console.error(`Can't set up ${flow.name}: ${error.message}.`);
      console.error('Start the stack in the website repo (PARITY_NEXT_PORT=3100 npm run parity:serve), or run with --no-reset.');
      process.exit(1);
    }
  }
  console.log(`\n${flow.name} (${flow.tags.join(', ')})`);
  const passed = Object.entries(env).flatMap(([name, value]) => ['-e', `${name}=${value}`]);
  const result = spawnSync('maestro', ['test', ...passed, join(FLOWS, flow.file)], { stdio: 'inherit' });
  results.push({ name: flow.name, passed: result.status === 0 });
}
if (reset && run.some((flow) => flow.tags.includes('cities'))) await control('/courier-cities/clear').catch(() => {});

console.log('');
for (const result of results) console.log(`${result.passed ? 'passed' : 'FAILED'}  ${result.name}`);
const failed = results.filter((result) => !result.passed).length;
console.log(`\n${results.length - failed} passed, ${failed} failed.`);
process.exit(failed > 0 || results.length === 0 ? 1 : 0);
