/** @jest-environment node */
// The pure parts of `npm run phone` (scripts/phone.mjs): the address it picks, the settings it refuses,
// waiting for a service, and stopping every process it started.
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
