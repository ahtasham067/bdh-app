// Runs the Maestro flows that need the website's local test stack (tag `stack`; README "Maestro flows"),
// one `maestro test` per flow, each after its set-up from this computer: the stack's data reset
// (POST /reset on its control server), and the courier's test cities and a flat delivery charge
// (maestro/stack.json) given to the flows tagged `cities`, the cities taken away for the others. Maestro's own scripts don't make these calls, as its docs don't say
// whether they run on the computer or on the phone.
//
//   npm run e2e:flows                    every stack flow but the offline ones
//   npm run e2e:flows -- --dev           on a development build: opens the JavaScript from Metro first
//   npm run e2e:flows -- --offline       the offline flows too (an emulator, or a phone on a cable)
//   npm run e2e:flows -- --flow browse   one flow (or more, each with --flow)
//   npm run e2e:flows -- --no-reset      no control server: only the flows that change no data
//
// It runs only against a stack on this computer: the control server (CONTROL_URL, default
// http://127.0.0.1:4012) on a loopback address, and the app's API answering its health check there: on a
// development build the address `npm run lan:env` wrote into .env.local (this computer's LAN address,
// forwarded by `npm run api:lan`), on the `e2e` build http://127.0.0.1:3100 (the emulator's 10.0.2.2).
// A flow that changes data never reaches another server.
//
// The variables of maestro/stack.json "env" are passed when set (METRO_URL with --dev); a flow tests one
// with `typeof`, so it may be left out.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAllDocuments } from 'yaml';

import { API_PORT, envApiUrl, httpGet, lanAddress, METRO_PORT } from './lan.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FLOWS = join(ROOT, 'maestro');
const stack = JSON.parse(readFileSync(join(ROOT, 'maestro', 'stack.json'), 'utf8'));
const CONTROL_URL = (process.env.CONTROL_URL || 'http://127.0.0.1:4012').replace(/\/$/, '');

const args = process.argv.slice(2);
const option = (name) => args.includes(name);
const named = [];
const unknown = [];
for (let at = 0; at < args.length; at += 1) {
  if (args[at] === '--flow') {
    const value = args[at + 1];
    if (!value || value.startsWith('--')) {
      console.error('--flow needs a flow name, like --flow browse.');
      process.exit(2);
    }
    named.push(value.replace(/^maestro\//, '').replace(/\.yaml$/, ''));
    at += 1;
  } else if (!['--dev', '--offline', '--no-reset'].includes(args[at])) unknown.push(args[at]);
}
if (unknown.length > 0) {
  console.error(`Unknown option: ${unknown.join(' ')}. See the top of scripts/e2e-flows.mjs.`);
  process.exit(2);
}
const reset = !option('--no-reset');

const LOOPBACK = ['127.0.0.1', 'localhost', '[::1]'];
const hostOf = (address) => {
  try {
    return new URL(address).hostname;
  } catch {
    return null;
  }
};
if (!LOOPBACK.includes(hostOf(CONTROL_URL))) {
  console.error(`The control server must be on this computer (CONTROL_URL is ${CONTROL_URL}).`);
  process.exit(2);
}

const env = {};
const lan = option('--dev') ? lanAddress() : null;
if (option('--dev')) {
  if (!lan) {
    console.error('No Wi-Fi or Ethernet address found for Metro.');
    process.exit(1);
  }
  env.METRO_URL = `http://${lan.address}:${METRO_PORT}`;
}
for (const name of Object.keys(env)) {
  if (!stack.env.includes(name)) throw new Error(`${name} is not in maestro/stack.json "env"`);
}

/** The API the app talks to, if it is the stack on this computer; otherwise the reason it isn't. */
async function stackApi() {
  let api = `http://127.0.0.1:${API_PORT}`;
  if (option('--dev')) {
    api = envApiUrl(ROOT);
    if (!api) return { problem: 'no EXPO_PUBLIC_API_BASE_URL in .env.local: run npm run lan:env (and npm run api:lan)' };
    if (hostOf(api) !== lan.address) return { problem: `the development build's API (${api}, from .env.local) is not this computer (${lan.address})` };
  }
  const health = await httpGet(`${api}/api/health`);
  if (health.status !== 200 || !health.body.includes('Stationery Store API')) {
    return { problem: `the test stack doesn't answer at ${api}/api/health (${health.status === 0 ? (health.error ?? 'no answer') : `HTTP ${health.status}`})` };
  }
  return { api };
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

const checked = await stackApi();
if (checked.problem) {
  console.error(`Not running: ${checked.problem}.`);
  console.error('Start the stack in the website repo (PARITY_NEXT_PORT=3100 npm run parity:serve); see README "Maestro flows".');
  process.exit(1);
}
console.log(`The app's API: ${checked.api} (the test stack).`);

const which = spawnSync('maestro', ['--version'], { encoding: 'utf8' });
if (which.error) {
  console.error('Maestro is not installed: see README "Maestro flows".');
  process.exit(1);
}

const results = [];
function report() {
  console.log('');
  for (const result of results) console.log(`${result.passed ? 'passed' : 'FAILED'}  ${result.name}`);
  const failed = results.filter((result) => !result.passed).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed${results.length < run.length ? `, ${run.length - results.length} not run` : ''}.`);
  return failed;
}

for (const flow of run) {
  if (reset) {
    try {
      // In this order: the reset empties the cities and puts the seed's rate card back.
      await control('/reset');
      if (flow.tags.includes('cities')) {
        await control('/courier-cities', { cities: stack.cities });
        await control('/delivery/flat', { charge: stack.deliveryCharge });
      } else await control('/courier-cities/clear');
    } catch (error) {
      console.error(`Can't set up ${flow.name}: ${error.message}.`);
      console.error('Start the stack in the website repo (PARITY_NEXT_PORT=3100 npm run parity:serve), or run with --no-reset.');
      report();
      process.exit(1);
    }
  }
  console.log(`\n${flow.name} (${flow.tags.join(', ')})`);
  const passed = Object.entries(env).flatMap(([name, value]) => ['-e', `${name}=${value}`]);
  const result = spawnSync('maestro', ['test', ...passed, join(FLOWS, flow.file)], { stdio: 'inherit' });
  results.push({ name: flow.name, passed: result.status === 0 });
}
if (reset && run.some((flow) => flow.tags.includes('cities'))) await control('/reset').catch(() => {});

const failed = report();
process.exit(failed > 0 || results.length === 0 ? 1 : 0);
