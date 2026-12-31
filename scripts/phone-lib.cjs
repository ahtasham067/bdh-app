// The testable parts of `npm run phone` (scripts/phone.mjs) and of the LAN helpers. CommonJS, so that
// Node's scripts and Jest (src/test/__tests__/phoneScript.test.ts) load the same file untransformed.
const { existsSync, readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');

const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
const VIRTUAL = /^(docker|br-|veth|virbr|vmnet|vboxnet|tun|tap|lo)/;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The Wi-Fi or Ethernet address among os.networkInterfaces(), preferring Wi-Fi, never Docker's or a
 * VPN's; `override` (LAN_IP) wins. `cidr` is missing when the override is on no interface here.
 */
function pickLanAddress(interfaces, override) {
  const all = Object.entries(interfaces).flatMap(([name, addresses]) =>
    (addresses ?? []).filter((item) => item.family === 'IPv4' && !item.internal).map(({ address, cidr }) => ({ name, address, cidr })),
  );
  if (override) return { address: override, name: 'LAN_IP', cidr: all.find((item) => item.address === override)?.cidr };
  const candidates = all.filter((item) => !VIRTUAL.test(item.name) && PRIVATE.test(item.address));
  candidates.sort((a, b) => Number(/^w/.test(b.name)) - Number(/^w/.test(a.name)));
  return candidates[0] ?? null;
}

/** The network of an address: 192.168.1.5/24 gives 192.168.1.0/24. */
function subnetOf(cidr) {
  const [address, bits] = cidr.split('/');
  const value = address.split('.').reduce((total, part) => total * 256 + Number(part), 0);
  const size = 2 ** (32 - Number(bits));
  const network = Math.floor(value / size) * size;
  return `${[24, 16, 8, 0].map((shift) => Math.floor(network / 2 ** shift) % 256).join('.')}/${bits}`;
}

/** One variable of a .env file's text (the last one wins, quotes removed), or null when unset or blank. */
function envValue(text, name) {
  let value = null;
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (match?.[1] === name) value = match[2].replace(/^(["'])(.*)\1$/, '$2').trim() || null;
  }
  return value;
}

/** Why the app's settings can't be used for a local test (they name a real server), or null when they can. */
function productionProblem(envText) {
  const env = envValue(envText, 'EXPO_PUBLIC_APP_ENV');
  if (env && env !== 'development') return `EXPO_PUBLIC_APP_ENV is "${env}", not development`;
  const api = envValue(envText, 'EXPO_PUBLIC_API_BASE_URL');
  if (!api) return null;
  let host;
  try {
    host = new URL(api).hostname;
  } catch {
    return 'EXPO_PUBLIC_API_BASE_URL is not a web address';
  }
  const local = host === 'localhost' || (/^\d+\.\d+\.\d+\.\d+$/.test(host) && (host.startsWith('127.') || PRIVATE.test(host)));
  return local ? null : `EXPO_PUBLIC_API_BASE_URL points at ${host}, which is not on this computer or your home network`;
}

/** Whether a Node version ("22.18.0") is at least major.minor. */
function nodeAtLeast(version, major, minor) {
  const [haveMajor, haveMinor] = version.split('.').map(Number);
  return haveMajor > major || (haveMajor === major && haveMinor >= minor);
}

/**
 * Asks `check` again until it answers true. Throws after `timeoutMs`, or as soon as `giveUp` returns a
 * reason (the process being waited for ended, Ctrl+C). `onWait(ms)` is told how long it has been.
 */
async function waitFor(what, check, { timeoutMs, intervalMs = 500, giveUp = () => null, onWait = () => {} }) {
  const start = Date.now();
  for (;;) {
    const before = giveUp();
    if (before) throw new Error(before);
    const ok = await check();
    // Asked again: what answered may be someone else's server while ours had already ended.
    const after = giveUp();
    if (after) throw new Error(after);
    if (ok) return;
    const waited = Date.now() - start;
    if (waited >= timeoutMs) throw new Error(`${what} was not ready after ${Math.round(timeoutMs / 1000)} s`);
    onWait(waited);
    await sleep(intervalMs);
  }
}

/** The program and arguments of a simple package.json script, run without npm so a signal arrives once. */
function scriptCommand(root, name) {
  const script = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).scripts?.[name];
  if (!script) throw new Error(`${path.join(root, 'package.json')} has no "${name}" script`);
  if (/[&|;<>$"'`\\]/.test(script)) throw new Error(`The "${name}" script is no longer one plain command: update scripts/phone.mjs`);
  const [program, ...args] = script.trim().split(/\s+/);
  if (program === 'node') return { command: process.execPath, args };
  return { command: path.join(root, 'node_modules', '.bin', program), args };
}

/**
 * Whether the website's test stack can start on the local database as it is (`parity:serve --keep-data`,
 * read in its scripts/parity/lib/serve-options.ts). An older website always resets it to the seed data.
 */
function stackKeepsData(website) {
  const options = path.join(website, 'scripts', 'parity', 'lib', 'serve-options.ts');
  return existsSync(options) && readFileSync(options, 'utf8').includes("'--keep-data'");
}

/** A log line without local keys and passwords (`supabase start` prints them). */
function redact(line) {
  if (/(secret|publishable|anon|service_role|access|jwt)[ _-]*(key|secret)?\b.*[:│|=]/i.test(line)) return '[a local key, not logged]';
  return line.replace(/\b(sb_(?:secret|publishable)_|eyJ)[\w.-]+/g, '[hidden]').replace(/(\w+:\/\/[^\s:/@]+):[^\s@/]+@/g, '$1:[hidden]@');
}

/** What to say about the firewall. `state` is on, off or unknown; `blocked` the ports known to be closed. */
function firewallAdvice({ kind, state, subnet, ports, blocked = [] }) {
  if (state === 'off') return { ok: true, lines: ['no firewall is on (ufw, firewalld): the phone can reach the ports'] };
  if (kind === 'firewalld') {
    if (blocked.length === 0) return { ok: true, lines: [`firewalld lets ${ports.join(', ')} through`] };
    return {
      ok: false,
      lines: [`firewalld blocks ${blocked.join(', ')}. Run:`, `  sudo firewall-cmd ${blocked.map((port) => `--add-port=${port}/tcp`).join(' ')}`],
    };
  }
  return {
    ok: false,
    lines: [
      'ufw is on, and its rules can only be read with sudo. Once, if you have not yet, run:',
      ...ports.map((port) => `  sudo ufw allow from ${subnet} to any port ${port} proto tcp`),
    ],
  };
}

const CITIES_AGAIN = 'then run npm run phone:cities (no restart needed)';

/**
 * What the Leopards city sync (scripts/phone-cities.mjs) means for checkout, in one line: how many cities,
 * or that Delivery is unavailable (unless `saved` cities are still there), why, and the fix. `envFile` is the
 * website's .env.local.
 */
function citiesMessage(result, envFile) {
  if (result.ok) return `${result.count} real Leopards cities loaded: Delivery works at checkout`;
  // The website's first sentence says what is wrong; the rest is about Vercel.
  const why = /^.*?\.(?=\s|$)/.exec(result.message)?.[0] ?? result.message;
  const fix =
    {
      missing: `Set LEOPARDS_API_KEY, LEOPARDS_API_PASSWORD and LEOPARDS_ENV in "${envFile}", ${CITIES_AGAIN}`,
      environment: `Set LEOPARDS_ENV=production (a live key) or LEOPARDS_ENV=staging (a test key) in "${envFile}", ${CITIES_AGAIN}`,
      auth: `Copy the key and password again from Leopards' portal (API management) into "${envFile}", check that LEOPARDS_ENV matches the key, ${CITIES_AGAIN}`,
      timeout: `Check the internet connection, or wait for Leopards, ${CITIES_AGAIN}`,
      unavailable: `Check the internet connection, or wait for Leopards, ${CITIES_AGAIN}`,
      supabase: `Run supabase start in the website's folder, ${CITIES_AGAIN}`,
      code: 'Update both repos (git pull, npm ci), then run npm run phone again',
    }[result.kind] ?? `Wait a little, ${CITIES_AGAIN}`;
  const effect = result.saved > 0 ? `The ${result.saved} cities loaded before are kept, not refreshed` : 'Delivery will show as unavailable at checkout';
  return `${effect}. Why: ${why} Fix: ${fix}`;
}

/** The variable every process of one run carries, so that all of them can be found again (Linux). */
const RUN_MARK = 'BDH_PHONE_RUN';

/** The live processes started, directly or not, with RUN_MARK=<id>, this one excepted. */
function markedProcesses(id) {
  if (!existsSync('/proc/self/environ')) return [];
  const wanted = `${RUN_MARK}=${id}`;
  return readdirSync('/proc')
    .filter((name) => /^\d+$/.test(name) && Number(name) !== process.pid)
    .filter((name) => {
      try {
        // A zombie's environment reads as empty, so one that only waits to be collected doesn't count.
        return readFileSync(`/proc/${name}/environ`, 'utf8').split('\0').includes(wanted);
      } catch {
        return false; // gone, or another user's
      }
    })
    .map(Number);
}

/** Sends a signal to a process (or, with a negative id, its group); false when it is gone. */
function signal(pid, name) {
  try {
    process.kill(pid, name);
    return true;
  } catch {
    return false;
  }
}

const running = (child) => child.pid !== undefined && child.exitCode === null && child.signalCode === null;

/**
 * Stops the services (last started first) and everything they started: SIGTERM once, so each can clean
 * up, then SIGKILL for what is left after `graceMs`. Returns the process ids that are still there.
 * A service is { child, group }: `group` when it was spawned detached, in a process group of its own.
 */
async function stopAll(services, id, { graceMs = 20_000, killMs = 3000 } = {}) {
  const left = () => [...new Set([...services.filter(({ child }) => running(child)).map(({ child }) => child.pid), ...markedProcesses(id)])];
  const until = async (ms) => {
    const deadline = Date.now() + ms;
    while (left().length > 0 && Date.now() < deadline) await sleep(100);
  };
  for (const { child, group } of [...services].reverse()) {
    if (running(child)) signal(group ? -child.pid : child.pid, 'SIGTERM');
  }
  await until(graceMs);
  for (const { child, group } of services) if (group && running(child)) signal(-child.pid, 'SIGKILL');
  for (const pid of left()) signal(pid, 'SIGKILL');
  await until(killMs);
  return left();
}

module.exports = {
  RUN_MARK,
  citiesMessage,
  envValue,
  firewallAdvice,
  markedProcesses,
  nodeAtLeast,
  pickLanAddress,
  productionProblem,
  redact,
  running,
  scriptCommand,
  signal,
  sleep,
  stackKeepsData,
  stopAll,
  subnetOf,
  waitFor,
};
