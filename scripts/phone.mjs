// One command to test the app on a phone over Wi-Fi: local Supabase, the website's test stack, the Wi-Fi
// forwarder and Metro, each waited for, all stopped again with Ctrl+C.
//   npm run phone                          start everything; the QR code shows in this terminal
//   npm run phone -- --stop-supabase       also stop the local Supabase at the end (its data stays)
// BDH_WEBSITE_DIR=<folder> names the website repo (default ../bdh); LAN_IP=192.168.x.y this computer's address.
// The website's local database stays as it is (parity:serve --keep-data): the settings, products and orders
// made there are never reset. The real Leopards cities are loaded for the test stack at each start
// (scripts/phone-cities.mjs), so that Delivery works at checkout. What already runs is reused, and then
// not stopped at the end.
// The services' own output goes to logs/ (git-ignored), without the local keys.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createWriteStream, existsSync, mkdirSync, readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createInterface } from 'node:readline';

import { API_PORT, httpGet, lanAddress, listening, METRO_PORT, writeEnvLocal } from './lan.mjs';
import {
  citiesMessage,
  envValue,
  firewallAdvice,
  markedProcesses,
  nodeAtLeast,
  productionProblem,
  redact,
  RUN_MARK,
  running,
  scriptCommand,
  signal,
  stackKeepsData,
  stopAll,
  subnetOf,
  waitFor,
} from './phone-lib.cjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const WEBSITE = path.resolve(ROOT, process.env.BDH_WEBSITE_DIR || '../bdh');
const LOGS = path.join(ROOT, 'logs');
const PAYFAST_PORT = 4014;
/** The test stack's control server: only the test stack has one, which tells it from any other website. */
const CONTROL_PORT = 4012;
const SUPABASE_URL = 'http://127.0.0.1:26421';
const STACK_HEALTH = `http://127.0.0.1:${API_PORT}/api/health`;

const RUN = randomUUID();
/** Every process of this run carries the mark; npm's own variables stay out of the website's commands. */
const ENV = {
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^npm_/i.test(name))),
  [RUN_MARK]: RUN,
};

/** A problem the person can fix: printed as it is, without a stack trace. */
class Problem extends Error {}

const say = (name, text) => console.log(`${`[${name}]`.padEnd(11)} ${text}`);
const logPath = (name) => path.join(LOGS, `${name}.log`);
const shown = (file) => path.relative(ROOT, file);

const services = [];
let stopping = null;
let halfStartedSupabase = false;

/** Starts a service in its own process group (this terminal's Ctrl+C reaches only this script), logging to a file. */
function startService(name, command, args, { cwd, env = {} }) {
  if (stopping) throw new Problem('Stopped.');
  const child = spawn(command, args, { cwd, env: { ...ENV, ...env }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const service = { name, child, group: true, tail: [], error: null };
  services.push(service);
  child.once('error', (error) => (service.error = error));
  const log = createWriteStream(logPath(name));
  for (const stream of [child.stdout, child.stderr]) {
    createInterface({ input: stream }).on('line', (line) => {
      const safe = redact(line);
      log.write(`${safe}\n`);
      if (safe.trim()) service.tail = [...service.tail.slice(-7), safe];
    });
  }
  return service;
}

/** Why waiting for a service is pointless, or null: Ctrl+C, or it ended. */
function ended(service) {
  if (stopping) return 'Stopped.';
  if (!service || (running(service.child) && !service.error)) return null;
  const why = service.error ? service.error.message : `it ended (exit code ${service.child.exitCode ?? service.child.signalCode})`;
  const tail = service.tail.map((line) => `    ${line}`).join('\n');
  return `The ${service.name} did not start: ${why}. Its log: ${shown(logPath(service.name))}${tail ? `\n${tail}` : ''}`;
}

/** Waits for a service, saying every 20 s that it still does. */
async function ready(name, what, check, timeoutMs, service) {
  let told = 0;
  await waitFor(what, check, {
    timeoutMs,
    giveUp: () => ended(service),
    onWait: (ms) => {
      if (ms - told < 20_000) return;
      told = ms;
      say(name, `still waiting for ${what} (${Math.round(ms / 1000)} s)`);
    },
  });
}

/** Runs a short command to its end: its exit code (null when it can't run or takes too long) and output. */
function run(command, args, { cwd = ROOT, timeoutMs = 20_000 } = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd, env: ENV, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    const timer = setTimeout(() => signal(-child.pid, 'SIGKILL'), timeoutMs);
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.once('error', () => {
      clearTimeout(timer);
      resolve({ code: null, output });
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      resolve({ code, output });
    });
  });
}

const readIfThere = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '');

/** Refuses settings that name a real server, before anything starts. Expo also reads these other files. */
function checkSafety() {
  for (const name of ['.env.local', '.env.development.local', '.env.development', '.env']) {
    const problem = productionProblem(readIfThere(path.join(ROOT, name)));
    if (!problem) continue;
    throw new Problem(
      `Refusing to run: in this app's ${name}, ${problem}.\n` +
        `  This command is for the local test stack only. Remove that line from ${name}, then run npm run phone again.`,
    );
  }
}

async function checkBasics() {
  if (!existsSync(path.join(WEBSITE, 'package.json'))) {
    throw new Problem(`The website repo is not at ${WEBSITE}.\n  Clone it there, or name its folder: BDH_WEBSITE_DIR="/path/to/bdh" npm run phone`);
  }
  const [docker, supabase, psql, metroBusy] = await Promise.all([
    run('docker', ['info', '--format', '{{.ServerVersion}}']),
    run('supabase', ['--version']),
    run('psql', ['--version']),
    listening('127.0.0.1', METRO_PORT),
  ]);
  const problems = [];
  if (!nodeAtLeast(process.versions.node, 22, 18)) {
    problems.push(`Node ${process.versions.node} is too old: the website's scripts need 22.18 or newer. Run: nvm install 22 && nvm use 22`);
  }
  if (docker.code !== 0) problems.push('Docker is not running (or not installed). Start Docker Desktop, or run: sudo systemctl start docker');
  if (supabase.code !== 0) problems.push('The supabase CLI is missing. Install it: https://supabase.com/docs/guides/local-development/cli/getting-started');
  if (psql.code !== 0) problems.push('psql is missing (the test stack loads its data with it). Run: sudo apt install postgresql-client');
  for (const [name, dir] of [
    ['this app', ROOT],
    ['the website', WEBSITE],
  ]) {
    if (!existsSync(path.join(dir, 'node_modules'))) problems.push(`The packages of ${name} are not installed. Run: cd "${dir}" && npm ci`);
  }
  if (envValue(readIfThere(path.join(WEBSITE, '.env.local')), 'SUPABASE_URL')?.replace(/\/$/, '') !== SUPABASE_URL) {
    problems.push(
      `The website's .env.local does not have the local Supabase address. Set this line in "${path.join(WEBSITE, '.env.local')}": SUPABASE_URL=${SUPABASE_URL}`,
    );
  }
  if (!stackKeepsData(WEBSITE)) {
    problems.push(
      `The website repo is older than this command: its test stack would reset the local database, with everything the admin set there. Update it: git -C "${WEBSITE}" pull`,
    );
  }
  if (metroBusy)
    problems.push(
      `Port ${METRO_PORT} is in use, probably by another Metro. Stop it (Ctrl+C in its terminal); to see what it is: ss -ltnp 'sport = :${METRO_PORT}'`,
    );
  if (problems.length > 0) throw new Problem(`Fix this first:\n${problems.map((problem) => `  - ${problem}`).join('\n')}`);
  say('check', `ok: website repo, Docker, supabase CLI, psql, Node ${process.versions.node}, the website's SUPABASE_URL`);
}

async function supabaseReady() {
  // Auth and the REST API (which needs the database) both answer through the gateway.
  const answers = await Promise.all([httpGet(`${SUPABASE_URL}/auth/v1/health`), httpGet(`${SUPABASE_URL}/rest/v1/`)]);
  return answers.every(({ status }) => status > 0 && status < 500);
}

async function startSupabase() {
  if (await supabaseReady()) {
    say('supabase', `already running on ${SUPABASE_URL}`);
    return;
  }
  say('supabase', `starting (the first time downloads its images); log: ${shown(logPath('supabase'))}`);
  const service = startService('supabase', 'supabase', ['start'], { cwd: WEBSITE });
  halfStartedSupabase = true;
  // The command ends by itself once the containers are up.
  await waitFor('Supabase', () => !running(service.child) || service.error !== null, {
    timeoutMs: 15 * 60_000,
    giveUp: () => (stopping ? 'Stopped.' : null),
  });
  if (service.child.exitCode !== 0) throw new Problem(ended(service));
  await ready('supabase', 'Supabase', supabaseReady, 120_000);
  halfStartedSupabase = false;
  say('supabase', `ready on ${SUPABASE_URL}`);
}

const stackControl = async () => (await httpGet(`http://127.0.0.1:${CONTROL_PORT}/emails`)).status === 200;
const healthy = async (url) => (await httpGet(url)).status === 200;

async function startStack() {
  const [portUsed, control] = await Promise.all([listening('127.0.0.1', API_PORT), stackControl()]);
  if (portUsed && !control) {
    // Never pass another website (it may use a real database) to the phone.
    throw new Problem(
      `Port ${API_PORT} is in use, but not by the website's test stack. Stop what runs there; to see what it is: ss -ltnp 'sport = :${API_PORT}'`,
    );
  }
  if (control) {
    say('website', portUsed ? 'the test stack already runs: using it' : 'the test stack is already starting in another terminal: waiting for it');
    await ready('website', 'the test stack', () => healthy(STACK_HEALTH), 10 * 60_000);
  } else {
    say('website', `building and starting the test stack; the local database stays as it is (a few minutes); log: ${shown(logPath('website'))}`);
    const { command, args } = scriptCommand(WEBSITE, 'parity:serve');
    // On loopback only, whatever the shell says: the forwarder is what the phone reaches.
    const env = { PARITY_NEXT_PORT: String(API_PORT), PARITY_NEXT_HOST: '127.0.0.1' };
    const service = startService('website', command, [...args, '--keep-data'], { cwd: WEBSITE, env });
    await ready('website', 'the test stack', () => healthy(STACK_HEALTH), 15 * 60_000, service);
  }
  say('website', `ready on http://127.0.0.1:${API_PORT}`);
}

/**
 * The real Leopards cities for the test stack, which drops its own list when it stops: without them
 * checkout offers Pickup only. The list the admin saved for the live courier is another one, left alone.
 * Never stops the start: a failure is one line with its fix.
 */
async function loadCities() {
  if (stopping) return;
  say('cities', 'asking Leopards for its city list (read-only)');
  const { command, args } = scriptCommand(ROOT, 'phone:cities');
  const { output } = await run(command, [...args, '--json'], { cwd: ROOT, timeoutMs: 60_000 });
  if (stopping) return;
  let result = { ok: false, kind: 'timeout', message: 'The city list did not come in time.' };
  try {
    result = JSON.parse(output.trim().split('\n').at(-1));
  } catch {
    // Killed after its time, or never run: the message above.
  }
  say('cities', citiesMessage(result, path.join(WEBSITE, '.env.local')));
}

async function startForwarder(lan, apiUrl) {
  writeEnvLocal(ROOT, apiUrl);
  say('wifi', `EXPO_PUBLIC_API_BASE_URL=${apiUrl} written to .env.local`);
  if (await healthy(`${apiUrl}/api/health`)) {
    say('wifi', `the stack already answers on ${apiUrl}: using that`);
  } else {
    const { command, args } = scriptCommand(ROOT, 'api:lan');
    const service = startService('forwarder', command, args, { cwd: ROOT, env: { LAN_IP: lan.address } });
    await ready('wifi', 'the forwarder', () => healthy(`${apiUrl}/api/health`), 30_000, service);
    say('wifi', `ready: ${apiUrl} reaches the test stack`);
  }
  // The first list is slow on a cold server: ask for it here, not on the phone.
  await ready('wifi', 'the products list', () => healthy(`${apiUrl}/api/products?page=1&perPage=20`), 60_000);
}

/** `npm run lan`'s own yes/no lines. */
async function showLanChecks(lan) {
  const { output } = await run(process.execPath, [path.join('scripts', 'lan.mjs')], { cwd: ROOT });
  const lines = output.split('\n').filter((line) => /^\[(yes|NO )\]/.test(line));
  for (const line of lines) {
    const metro = line.includes(`] Metro on ${lan.address}`);
    say('lan', metro ? `[next] Metro on ${lan.address}:${METRO_PORT}` : line.replace(/\s{2,}/g, '  ').trim());
  }
}

async function showPorts(lan) {
  const ports = [METRO_PORT, API_PORT, PAYFAST_PORT];
  if (!(await listening(lan.address, PAYFAST_PORT))) {
    say('ports', `${PAYFAST_PORT} does not answer on ${lan.address}: everything works but the online payment page (log: ${shown(logPath('forwarder'))})`);
  }
  const firewalld = await run('firewall-cmd', ['--state']);
  let firewall = { kind: 'ufw', state: /^ENABLED=yes/im.test(readIfThere('/etc/ufw/ufw.conf')) ? 'on' : 'off' };
  if (firewalld.code === 0) {
    const open = await Promise.all(ports.map((port) => run('firewall-cmd', [`--query-port=${port}/tcp`])));
    firewall = { kind: 'firewalld', state: 'on', blocked: ports.filter((_, index) => open[index].code !== 0) };
  }
  const { lines } = firewallAdvice({ ...firewall, subnet: lan.cidr ? subnetOf(lan.cidr) : `${lan.address}/24`, ports });
  for (const line of lines) say('firewall', line);
}

/**
 * Asks Metro for the Android app as the phone will. The cache was cleared, so the first build takes a
 * minute or two: done now, it is ready when the QR code is scanned.
 */
async function buildApp(metroUrl) {
  const manifest = await fetch(metroUrl, { headers: { 'expo-platform': 'android', accept: 'application/expo+json,application/json' } });
  const url = (await manifest.json()).launchAsset?.url;
  if (!url) throw new Error('Metro named no bundle');
  // node:http has no time limit of its own; fetch gives up after five minutes.
  const status = await new Promise((resolve, reject) => {
    const request = http.get(url, (response) => {
      response.resume();
      response.once('end', () => resolve(response.statusCode));
      response.once('error', reject);
    });
    request.once('error', reject);
  });
  if (status !== 200) throw new Error(`HTTP ${status}`);
}

/** Metro in this terminal, with its keys (r, m, ?), until it ends: by itself, or Ctrl+C. */
async function runMetro(lan, apiUrl) {
  const metroUrl = `http://${lan.address}:${METRO_PORT}`;
  if (stopping) return 0;
  say('metro', 'starting; the QR code comes below');
  const { command, args } = scriptCommand(ROOT, 'start');
  const child = spawn(command, [...args, '--clear'], {
    cwd: ROOT,
    // The QR code must hold the Wi-Fi address, not one of Docker's networks. The API address is given
    // here too, because a variable of the shell would win over .env.local.
    env: { ...ENV, REACT_NATIVE_PACKAGER_HOSTNAME: lan.address, EXPO_PUBLIC_API_BASE_URL: apiUrl, EXPO_PUBLIC_APP_ENV: 'development' },
    stdio: 'inherit',
  });
  const service = { name: 'metro', child, group: false, tail: [], error: null };
  services.push(service);
  const exit = new Promise((resolve) => {
    child.once('error', (error) => {
      service.error = error;
      resolve(1);
    });
    child.once('exit', (code) => resolve(code ?? 0));
  });
  const up = waitFor('Metro', async () => (await httpGet(`${metroUrl}/status`)).body.includes('packager-status:running'), {
    timeoutMs: 180_000,
    giveUp: () => (stopping || !running(child) ? 'Metro ended.' : null),
  }).then(
    () => {
      console.log('');
      say('metro', `ready on ${metroUrl}`);
      say('phone', 'same Wi-Fi as this computer; scan the QR code with the camera');
      say('phone', `or, in BDH: "Enter URL manually": ${metroUrl}`);
      say('phone', `check in its browser: ${metroUrl}/status and ${apiUrl}/api/health`);
      say('phone', 'Ctrl+C here stops everything');
      say('metro', 'building the app (a minute or two); the phone opens it once this is done');
      buildApp(metroUrl).then(
        () => stopping || say('metro', 'the app is built: open it on the phone'),
        (error) => stopping || say('metro', `the app did not build (${error.message}): see the messages here`),
      );
    },
    (error) => {
      if (!stopping && running(child)) say('metro', error.message);
    },
  );
  // The stack or the forwarder ending under a running Metro would only show on the phone: say it here.
  for (const other of services) {
    if (other.name === 'website' || other.name === 'forwarder') {
      other.child.once('exit', () => {
        if (!stopping)
          say(other.name, `it stopped by itself: the app has no shop now. Press Ctrl+C and run npm run phone again. Log: ${shown(logPath(other.name))}`);
      });
    }
  }
  const code = await exit;
  await up;
  if (service.error) throw service.error;
  return code;
}

/** Stops everything this run started; every caller gets the same, single clean-up. */
function stop() {
  stopping ??= (async () => {
    const started = services.filter(({ child }) => running(child)).map(({ name }) => name);
    if (started.length > 0) say('stop', `stopping ${started.join(', ')}`);
    const left = await stopAll(services, RUN);
    if (process.argv.includes('--stop-supabase') || halfStartedSupabase) {
      say('stop', 'stopping Supabase (its data stays)');
      const { code } = await run('supabase', ['stop'], { cwd: WEBSITE, timeoutMs: 120_000 });
      if (code !== 0) say('stop', `Supabase did not stop. Run: cd "${WEBSITE}" && supabase stop`);
    }
    if (left.length > 0) say('stop', `still running, stop them yourself: kill -9 ${left.join(' ')}`);
    else say('stop', 'done: nothing this command started is still running');
    return left.length === 0;
  })();
  return stopping;
}

async function finish(code) {
  const clean = await stop();
  process.exit(clean ? code : 1);
}

async function main() {
  const unknown = process.argv.slice(2).filter((arg) => arg !== '--stop-supabase');
  if (unknown.length > 0) throw new Problem(`Unknown option ${unknown[0]}. Usage: npm run phone [-- --stop-supabase]`);
  mkdirSync(LOGS, { recursive: true });
  checkSafety();
  await checkBasics();
  const lan = lanAddress();
  if (!lan) throw new Problem('No Wi-Fi or Ethernet address found. Connect this computer to the same Wi-Fi as the phone.');
  const apiUrl = `http://${lan.address}:${API_PORT}`;
  say('check', `this computer on the network: ${lan.address} (${lan.name})`);
  await startSupabase();
  await startStack();
  await loadCities();
  await startForwarder(lan, apiUrl);
  await showLanChecks(lan);
  await showPorts(lan);
  return runMetro(lan, apiUrl);
}

// Ctrl+C can arrive several times (the terminal and npm both send it): the clean-up runs once and is
// bounded in time, so the later ones are ignored.
for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(name, () => void finish(0));
// The terminal was closed: writing to it must not stop the clean-up.
for (const stream of [process.stdout, process.stderr]) stream.on('error', () => {});
const crashed = (error) => {
  if (!stopping) console.error(`\n${error instanceof Problem ? error.message : (error?.stack ?? error)}`);
  void finish(1);
};
process.on('uncaughtException', crashed);
process.on('unhandledRejection', crashed);
// The last resort, should this script end without its clean-up.
process.on('exit', () => {
  for (const pid of markedProcesses(RUN)) signal(pid, 'SIGKILL');
});

try {
  await finish(await main());
} catch (error) {
  if (stopping) await finish(0);
  // A wait that failed explains itself; anything else is a bug and keeps its stack trace.
  crashed(error instanceof Error && /was not ready after|did not start/.test(error.message) ? new Problem(error.message) : error);
}
