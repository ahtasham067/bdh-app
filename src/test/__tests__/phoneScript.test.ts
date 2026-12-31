/** @jest-environment node */
// The pure parts of `npm run phone` (scripts/phone.mjs): the address it picks, the settings it refuses,
// waiting for a service, and stopping every process it started.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const lib = require('../../../scripts/phone-lib.cjs');

const ROOT = join(__dirname, '..', '..', '..');
const ipv4 = (address: string, internal = false) => ({ family: 'IPv4', address, internal, cidr: `${address}/24` });

describe('the computer address on the Wi-Fi', () => {
  const interfaces = {
    lo: [ipv4('127.0.0.1', true)],
    docker0: [ipv4('172.17.0.1')],
    'br-6b0e55e15d65': [ipv4('172.18.0.1')],
    tun0: [ipv4('10.8.0.2')],
    enp3s0: [{ family: 'IPv6', address: 'fe80::1', internal: false, cidr: 'fe80::1/64' }, ipv4('192.168.1.9')],
    wlo1: [ipv4('192.168.1.5')],
  };

  test('is the Wi-Fi one, never Docker or a VPN', () => {
    expect(lib.pickLanAddress(interfaces)).toEqual({ name: 'wlo1', address: '192.168.1.5', cidr: '192.168.1.5/24' });
  });

  test('is the Ethernet one without Wi-Fi, and nothing without either', () => {
    expect(lib.pickLanAddress({ ...interfaces, wlo1: undefined })?.address).toBe('192.168.1.9');
    expect(lib.pickLanAddress({ lo: interfaces.lo, docker0: interfaces.docker0 })).toBeNull();
    expect(lib.pickLanAddress({ wlo1: [ipv4('8.8.8.8')] })).toBeNull();
  });

  test('LAN_IP wins', () => {
    expect(lib.pickLanAddress(interfaces, '192.168.1.9')).toEqual({ name: 'LAN_IP', address: '192.168.1.9', cidr: '192.168.1.9/24' });
    expect(lib.pickLanAddress(interfaces, '192.168.7.7')).toEqual({ name: 'LAN_IP', address: '192.168.7.7', cidr: undefined });
  });

  test.each([
    ['192.168.1.5/24', '192.168.1.0/24'],
    ['10.20.30.40/20', '10.20.16.0/20'],
    ['172.20.10.3/28', '172.20.10.0/28'],
  ])('the network of %s is %s', (cidr, network) => expect(lib.subnetOf(cidr)).toBe(network));
});

describe('the settings it refuses', () => {
  test.each([
    '',
    'EXPO_PUBLIC_API_BASE_URL=',
    'EXPO_PUBLIC_API_BASE_URL=http://192.168.1.5:3100',
    'EXPO_PUBLIC_API_BASE_URL="http://localhost:3100"',
    '# EXPO_PUBLIC_API_BASE_URL=https://api.example.com\nEXPO_PUBLIC_APP_ENV=development',
  ])('accepts %j', (text) => expect(lib.productionProblem(text)).toBeNull());

  test.each([
    ['EXPO_PUBLIC_API_BASE_URL=https://api.example.com', 'api.example.com'],
    ['export EXPO_PUBLIC_API_BASE_URL = "http://www.example.com"', 'www.example.com'],
    ['EXPO_PUBLIC_API_BASE_URL=https://10.example.com', '10.example.com'],
    ['EXPO_PUBLIC_API_BASE_URL=http://203.0.113.7:3100', '203.0.113.7'],
    ['EXPO_PUBLIC_API_BASE_URL=nonsense', 'not a web address'],
    ['EXPO_PUBLIC_APP_ENV=production', 'production'],
  ])('refuses %j', (text, why) => expect(lib.productionProblem(text)).toContain(why));

  test('says the host only, never a password in the address', () => {
    expect(lib.productionProblem('EXPO_PUBLIC_API_BASE_URL=https://me:hunter2@api.example.com')).not.toContain('hunter2');
  });
});

describe('waiting for a service', () => {
  test('asks until it answers', async () => {
    let asked = 0;
    await lib.waitFor('it', async () => (asked += 1) === 3, { timeoutMs: 5000, intervalMs: 1 });
    expect(asked).toBe(3);
  });

  test('gives up after the time allowed, and tells how long it waits', async () => {
    const waits: number[] = [];
    const options = { timeoutMs: 40, intervalMs: 5, onWait: (ms: number) => waits.push(ms) };
    await expect(lib.waitFor('Metro', async () => false, options)).rejects.toThrow('Metro was not ready after');
    expect(waits.length).toBeGreaterThan(0);
  });

  test('gives up at once when the process ended, even if something else answers', async () => {
    const check = jest.fn(async () => true);
    let calls = 0;
    const giveUp = () => ((calls += 1) === 2 ? 'it ended' : null);
    await expect(lib.waitFor('it', check, { timeoutMs: 5000, giveUp })).rejects.toThrow('it ended');
    expect(check).toHaveBeenCalledTimes(1);
  });
});

describe('the commands it runs', () => {
  let dir: string;
  const scripts = (value: Record<string, string>) => writeFileSync(join(dir, 'package.json'), JSON.stringify({ scripts: value }));
  beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'bdh phone '))));
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  test('are the package.json scripts, without npm between', () => {
    scripts({ serve: 'node --flag scripts/serve.ts', start: 'expo start --dev-client' });
    expect(lib.scriptCommand(dir, 'serve')).toEqual({ command: process.execPath, args: ['--flag', 'scripts/serve.ts'] });
    expect(lib.scriptCommand(dir, 'start')).toEqual({ command: join(dir, 'node_modules', '.bin', 'expo'), args: ['start', '--dev-client'] });
  });

  test('are refused when missing or not one plain command', () => {
    scripts({ serve: 'npm run build && node serve.ts' });
    expect(() => lib.scriptCommand(dir, 'serve')).toThrow('no longer one plain command');
    expect(() => lib.scriptCommand(dir, 'gone')).toThrow('has no "gone" script');
  });

  test("this app's own are plain commands, and npm run phone exists", () => {
    expect(lib.scriptCommand(ROOT, 'start').args).toEqual(['start', '--dev-client']);
    expect(lib.scriptCommand(ROOT, 'api:lan').args).toEqual(['scripts/lan-proxy.mjs']);
    expect(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts.phone).toBe('node scripts/phone.mjs');
  });
});

describe('the local database of the website', () => {
  const made: string[] = [];
  afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));
  const website = (options?: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'website-'));
    made.push(dir);
    if (options !== undefined) {
      mkdirSync(join(dir, 'scripts', 'parity', 'lib'), { recursive: true });
      writeFileSync(join(dir, 'scripts', 'parity', 'lib', 'serve-options.ts'), options);
    }
    return dir;
  };

  test('is kept: the test stack is started with --keep-data, never without', () => {
    const script = readFileSync(join(ROOT, 'scripts', 'phone.mjs'), 'utf8');
    expect(script).toContain("startService('website', command, [...args, '--keep-data']");
    expect(script.split("startService('website'")).toHaveLength(2);
    expect(script).not.toContain('/reset');
  });

  test('a website that would reset it is refused', () => {
    expect(lib.stackKeepsData(website("args.includes('--keep-data')"))).toBe(true);
    expect(lib.stackKeepsData(website("args.includes('--no-build')"))).toBe(false);
    expect(lib.stackKeepsData(website())).toBe(false);
    expect(readFileSync(join(ROOT, 'scripts', 'phone.mjs'), 'utf8')).toContain('if (!stackKeepsData(WEBSITE)) {');
  });
});

test.each([
  ['22.18.0', true],
  ['22.17.9', false],
  ['20.19.0', false],
  ['24.0.0', true],
])('Node %s is new enough: %s', (version, ok) => expect(lib.nodeAtLeast(version, 22, 18)).toBe(ok));

test('the logs hold no local key or database password', () => {
  expect(lib.redact('│ Secret      │ sb_secret_abc123 │')).not.toContain('abc123');
  expect(lib.redact('service_role key: eyJhbGciOi.eyJpc3Mi.sig')).not.toContain('eyJ');
  expect(lib.redact('│ URL │ postgresql://postgres:hunter2@127.0.0.1:26422/postgres │')).not.toContain('hunter2');
  expect(lib.redact('Stack ready at http://127.0.0.1:3100; control on port 4012.')).toBe('Stack ready at http://127.0.0.1:3100; control on port 4012.');
});

describe('the firewall advice', () => {
  const base = { subnet: '192.168.1.0/24', ports: [8081, 3100, 4014] };

  test('ufw: one exact command per port, for the home network only', () => {
    const advice = lib.firewallAdvice({ ...base, kind: 'ufw', state: 'on' });
    expect(advice.ok).toBe(false);
    for (const port of base.ports) expect(advice.lines).toContain(`  sudo ufw allow from 192.168.1.0/24 to any port ${port} proto tcp`);
  });

  test('firewalld: only the blocked ports', () => {
    const advice = lib.firewallAdvice({ ...base, kind: 'firewalld', state: 'on', blocked: [4014] });
    expect(advice.lines).toContain('  sudo firewall-cmd --add-port=4014/tcp');
    expect(lib.firewallAdvice({ ...base, kind: 'firewalld', state: 'on', blocked: [] }).ok).toBe(true);
  });

  test('nothing to do while no firewall is on', () => {
    const advice = lib.firewallAdvice({ ...base, kind: 'ufw', state: 'off' });
    expect(advice.ok).toBe(true);
    expect(advice.lines.join()).not.toContain('sudo');
  });
});

describe('stopping everything', () => {
  const onLinux = process.platform === 'linux' ? test : test.skip;
  const alive = (pid: number) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  let id: string;
  const children: ChildProcess[] = [];
  /** Starts Node code in a group of its own and waits until it prints a line. */
  const start = async (code: string) => {
    const child = spawn(process.execPath, ['-e', code], { detached: true, stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, [lib.RUN_MARK]: id } });
    children.push(child);
    const line = await new Promise<string>((resolve) => child.stdout!.once('data', (chunk) => resolve(String(chunk).trim())));
    return { service: { name: 'it', child, group: true }, line };
  };
  beforeEach(() => (id = `test-${process.pid}-${Date.now()}`));
  afterEach(() => {
    for (const pid of lib.markedProcesses(id)) lib.signal(pid, 'SIGKILL');
    children.length = 0;
  });

  test('asks once with SIGTERM, so a service can clean up after itself', async () => {
    const { service } = await start(
      `let n = 0; process.on('SIGTERM', () => { n += 1; setTimeout(() => process.exit(n), 200); }); setInterval(() => {}, 1000); console.log('up')`,
    );
    expect(await lib.stopAll([service], id)).toEqual([]);
    expect(service.child.exitCode).toBe(1);
  });

  test('kills a service that ignores SIGTERM', async () => {
    const { service } = await start(`process.on('SIGTERM', () => {}); setInterval(() => {}, 1000); console.log('up')`);
    expect(await lib.stopAll([service], id, { graceMs: 200 })).toEqual([]);
    expect(service.child.signalCode).toBe('SIGKILL');
  });

  onLinux('finds what a service left behind in another process group, even after the service ended', async () => {
    const { service, line } = await start(
      `const { spawn } = require('node:child_process');
       const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' });
       child.unref(); console.log(child.pid);`,
    );
    const orphan = Number(line);
    if (service.child.exitCode === null) await new Promise((resolve) => service.child.once('exit', resolve));
    expect(alive(orphan)).toBe(true);
    expect(lib.markedProcesses(id)).toEqual([orphan]);
    expect(await lib.stopAll([service], id, { graceMs: 200 })).toEqual([]);
    // Killed; whoever adopted it may take a moment to collect it.
    for (let tries = 0; alive(orphan) && tries < 50; tries += 1) await lib.sleep(50);
    expect(alive(orphan)).toBe(false);
  });

  test('has nothing to do for services that ended or never started', async () => {
    expect(await lib.stopAll([{ child: { pid: undefined, exitCode: null, signalCode: null }, group: true }], id)).toEqual([]);
  });
});

describe('what it says about the Leopards cities', () => {
  const ENV_FILE = '/shop/.env.local';

  test('how many were loaded', () => {
    expect(lib.citiesMessage({ ok: true, count: 3 }, ENV_FILE)).toBe('3 real Leopards cities loaded: Delivery works at checkout');
  });

  test.each([
    ['missing', 'LEOPARDS_API_KEY, LEOPARDS_API_PASSWORD and LEOPARDS_ENV in "/shop/.env.local"'],
    ['environment', 'LEOPARDS_ENV=production'],
    ['auth', 'Copy the key and password again'],
    ['timeout', 'internet connection'],
    ['unavailable', 'internet connection'],
    ['refused', 'npm run phone:cities'],
  ])('%s: one line with why and the fix', (kind, fix) => {
    const line = lib.citiesMessage({ ok: false, kind, message: 'It is in .env.local. Then redeploy.' }, ENV_FILE);
    expect(line).toMatch(/^Delivery will show as unavailable at checkout\. Why: It is in \.env\.local\. Fix: /);
    expect(line).toContain(fix);
    expect(line).not.toMatch(/\n|redeploy/);
  });

  test('cities loaded before still work when a refresh fails', () => {
    expect(lib.citiesMessage({ ok: false, kind: 'timeout', message: 'Late.', saved: 3 }, ENV_FILE)).toMatch(
      /^The 3 cities loaded before are kept, not refreshed\./,
    );
  });
});

// The real script against a stand-in website folder: its Leopards adapter is a stub, so nothing here can
// reach Leopards, and its `supabase` command only prints a local address.
describe('loading the Leopards cities (scripts/phone-cities.mjs)', () => {
  const KEY = 'stub-key-1';
  const PASSWORD = 'stub-password-1';
  const CREDENTIALS = `LEOPARDS_API_KEY=${KEY}\nLEOPARDS_API_PASSWORD=${PASSWORD}\n`;
  let dir: string;

  const write = (file: string, text: string) => {
    mkdirSync(join(dir, file, '..'), { recursive: true });
    writeFileSync(join(dir, file), text);
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'bdh-cities-'));
    write(
      'lib/server/courier/leopards.ts',
      `import 'server-only';
       export function leopardsSetup(env: Record<string, string | undefined>) {
         if (!env.LEOPARDS_API_KEY) return { ok: false, kind: 'missing', message: 'Missing credentials.' };
         if (!env.LEOPARDS_ENV) return { ok: false, kind: 'environment', message: 'Wrong environment: LEOPARDS_ENV is not set.' };
         return { ok: true, config: { apiKey: env.LEOPARDS_API_KEY, apiPassword: env.LEOPARDS_API_PASSWORD, env: env.LEOPARDS_ENV } };
       }
       export class LeopardsProvider {
         constructor(readonly config: { apiKey: string; env: string }) {}
         async cities() {
           if (this.config.env === 'staging') throw Object.assign(new Error('Refused: ' + this.config.apiKey), { kind: 'auth' });
           return [{ id: '1', name: 'Alpha' }, { id: '2', name: 'Bravo' }];
         }
       }`,
    );
    write(
      'lib/store.ts',
      `import { writeFileSync } from 'node:fs';\nexport const save = (value: unknown) => writeFileSync(${JSON.stringify(join(dir, 'saved.json'))}, JSON.stringify(value));`,
    );
    write(
      'lib/server/backend/courier-cities.ts',
      `import { save } from '@/lib/store';
       export async function syncCourierCities(provider: { name: string; cities(): Promise<unknown[]> }) {
         try {
           const cities = await provider.cities();
           save({ provider: provider.name, members: Object.keys(provider), url: process.env.SUPABASE_URL, cities });
           return { ok: true, count: cities.length };
         } catch (error) {
           return { ok: false, error: (error as Error).message };
         }
       }`,
    );
    supabaseAt('http://127.0.0.1:26421');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const supabaseAt = (url: string) => {
    write('bin/supabase', `#!/bin/sh\necho '${JSON.stringify({ API_URL: url, SECRET_KEY: 'stub' })}'\n`);
    chmodSync(join(dir, 'bin/supabase'), 0o755);
  };

  function sync(envLocal: string, shell: Record<string, string> = {}) {
    write('.env.local', envLocal);
    const { command, args } = lib.scriptCommand(ROOT, 'phone:cities');
    const env = { ...process.env, BDH_WEBSITE_DIR: dir, PATH: `${join(dir, 'bin')}:${process.env.PATH}`, ...shell };
    const { status, stdout, stderr } = spawnSync(command, [...args, '--json'], { cwd: ROOT, env, encoding: 'utf8' });
    const output = stdout + stderr;
    expect(output).not.toContain(KEY);
    expect(output).not.toContain(PASSWORD);
    return { status, result: JSON.parse(stdout.trim().split('\n').at(-1)!) };
  }

  test("saves Leopards' answer, unchanged, where the test stack reads its cities, through a courier that can't book", () => {
    expect(sync(`${CREDENTIALS}LEOPARDS_ENV=production`)).toEqual({ status: 0, result: { ok: true, count: 2 } });
    expect(JSON.parse(readFileSync(join(dir, 'saved.json'), 'utf8'))).toEqual({
      provider: 'mock',
      members: ['name', 'cities'],
      url: 'http://127.0.0.1:26421',
      cities: [
        { id: '1', name: 'Alpha' },
        { id: '2', name: 'Bravo' },
      ],
    });
  });

  test('refuses without LEOPARDS_ENV or the key in the website .env.local, whatever the shell holds', () => {
    const shell = { LEOPARDS_ENV: 'production', LEOPARDS_API_KEY: 'x', LEOPARDS_API_PASSWORD: 'y' };
    expect(sync(CREDENTIALS, shell)).toMatchObject({ status: 1, result: { ok: false, kind: 'environment' } });
    expect(sync('', shell)).toMatchObject({ status: 1, result: { ok: false, kind: 'missing' } });
    expect(existsSync(join(dir, 'saved.json'))).toBe(false);
  });

  test('a rejection keeps its kind, and the key is hidden even when the answer repeats it', () => {
    expect(sync(`${CREDENTIALS}LEOPARDS_ENV=staging`)).toMatchObject({ status: 1, result: { ok: false, kind: 'auth', message: 'Refused: [hidden]' } });
  });

  test('refuses a Supabase that is not on this computer', () => {
    supabaseAt('https://shop.supabase.co');
    expect(sync(`${CREDENTIALS}LEOPARDS_ENV=production`)).toMatchObject({ status: 1, result: { ok: false, kind: 'supabase' } });
    expect(existsSync(join(dir, 'saved.json'))).toBe(false);
  });
});
