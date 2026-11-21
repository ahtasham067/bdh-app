// Wi-Fi development helper: prints this computer's LAN address and what the phone needs.
//   npm run lan          print the addresses and check the ports
//   npm run lan:env      also write EXPO_PUBLIC_API_BASE_URL=http://<LAN IP>:3100 into .env.local
// LAN_IP=192.168.x.y overrides the address it picks (the Wi-Fi or Ethernet one, never Docker's).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const METRO_PORT = 8081;
export const API_PORT = 3100;

const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
const VIRTUAL = /^(docker|br-|veth|virbr|vmnet|vboxnet|tun|tap|lo)/;

/** This computer's address on the Wi-Fi or Ethernet network, preferring Wi-Fi. */
export function lanAddress() {
  if (process.env.LAN_IP) return { address: process.env.LAN_IP, name: 'LAN_IP' };
  const candidates = Object.entries(os.networkInterfaces())
    .filter(([name]) => !VIRTUAL.test(name))
    .flatMap(([name, addresses]) =>
      (addresses ?? [])
        .filter((item) => item.family === 'IPv4' && !item.internal && PRIVATE.test(item.address))
        .map((item) => ({ name, address: item.address })),
    );
  candidates.sort((a, b) => Number(/^w/.test(b.name)) - Number(/^w/.test(a.name)));
  return candidates[0] ?? null;
}

/** Whether something accepts TCP connections at host:port (within 1 s). */
export function listening(host, port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port, timeout: 1000 });
    const done = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

function writeEnvLocal(root, apiUrl) {
  const file = path.join(root, '.env.local');
  const source = existsSync(file) ? file : path.join(root, '.env.example');
  const lines = readFileSync(source, 'utf8').split('\n');
  const line = `EXPO_PUBLIC_API_BASE_URL=${apiUrl}`;
  const index = lines.findIndex((item) => item.startsWith('EXPO_PUBLIC_API_BASE_URL='));
  if (index >= 0) lines[index] = line;
  else lines.push(line);
  writeFileSync(file, lines.join('\n'));
  return file;
}

async function main() {
  const root = path.resolve(import.meta.dirname, '..');
  const lan = lanAddress();
  if (!lan) {
    console.error('No Wi-Fi or Ethernet address found. Connect this computer to the same network as the phone.');
    process.exit(1);
  }
  const ip = lan.address;
  const metroUrl = `http://${ip}:${METRO_PORT}`;
  const apiUrl = `http://${ip}:${API_PORT}`;
  const [stack, apiOnLan, metro] = await Promise.all([listening('127.0.0.1', API_PORT), listening(ip, API_PORT), listening(ip, METRO_PORT)]);
  const mark = (ok) => (ok ? 'yes' : 'NO ');

  console.log(`LAN IP        ${ip} (${lan.name})`);
  console.log(`Metro         ${metroUrl}   in BDH's launcher: "Enter URL manually"`);
  console.log(`API           ${apiUrl}   EXPO_PUBLIC_API_BASE_URL in .env.local`);
  console.log(`Dev link      exp+bdh-app://expo-development-client/?url=${encodeURIComponent(metroUrl)}`);
  console.log('');
  console.log(`[${mark(stack)}] test stack on 127.0.0.1:${API_PORT}        (website repo: PARITY_NEXT_PORT=3100 npm run parity:serve)`);
  console.log(`[${mark(apiOnLan)}] test stack on ${ip}:${API_PORT}     (npm run api:lan, while the stack listens on 127.0.0.1 only)`);
  console.log(`[${mark(metro)}] Metro on ${ip}:${METRO_PORT}          (npm start)`);
  console.log('');
  console.log('These checks run on this computer, so they pass even if the firewall blocks the phone. From the phone,');
  console.log(`open ${metroUrl}/status in its browser: "packager-status:running" means Wi-Fi and firewall are fine.`);

  if (process.argv.includes('--write')) {
    const file = writeEnvLocal(root, apiUrl);
    console.log(`\nWrote EXPO_PUBLIC_API_BASE_URL=${apiUrl} to ${path.relative(root, file)}. Restart Metro: npm start -- --clear`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
