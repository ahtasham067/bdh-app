// Wi-Fi development helper: prints this computer's LAN address and checks what the phone needs.
//   npm run lan          print the addresses and check, over HTTP, the test stack, the address the phone
//                        uses (the forwarder or the stack itself), the products list, Metro, and the API
//                        address in .env.local (a stale Wi-Fi address or localhost is flagged)
//   npm run lan:env      also write EXPO_PUBLIC_API_BASE_URL=http://<LAN IP>:3100 into .env.local
// LAN_IP=192.168.x.y overrides the address it picks (the Wi-Fi or Ethernet one, never Docker's).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import http from 'node:http';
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

/** GET a URL asking for JSON: its status, a header and a little of the body; status 0 when nothing answered (3 s). */
export function httpGet(url) {
  return new Promise((resolve) => {
    const request = http.get(url, { headers: { Accept: 'application/json' }, timeout: 3000 }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => {
        if (body.length < 4000) body += chunk;
      });
      response.on('end', () => resolve({ status: response.statusCode ?? 0, proxy: response.headers['x-lan-proxy'] ?? null, body }));
    });
    request.on('timeout', () => request.destroy(new Error('timeout')));
    request.on('error', (error) => resolve({ status: 0, proxy: null, body: '', error: error.code ?? error.message }));
  });
}

/** EXPO_PUBLIC_API_BASE_URL as .env.local sets it, or null. */
export function envApiUrl(root) {
  const file = path.join(root, '.env.local');
  if (!existsSync(file)) return null;
  const line = readFileSync(file, 'utf8')
    .split('\n')
    .find((item) => item.startsWith('EXPO_PUBLIC_API_BASE_URL='));
  return line ? line.slice('EXPO_PUBLIC_API_BASE_URL='.length).trim() || null : null;
}

/** How many products a /api/products answer holds, or null when it isn't one. */
function productCount(body) {
  try {
    const data = JSON.parse(body);
    return Array.isArray(data?.products) ? data.products.length : null;
  } catch {
    return null;
  }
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
  const [stack, phone, products, metro] = await Promise.all([
    httpGet(`http://127.0.0.1:${API_PORT}/api/health`),
    httpGet(`${apiUrl}/api/health`),
    httpGet(`${apiUrl}/api/products?page=1&perPage=20`),
    listening(ip, METRO_PORT),
  ]);
  const writing = process.argv.includes('--write');
  const configured = writing ? apiUrl : envApiUrl(root);
  const mark = (ok) => (ok ? 'yes' : 'NO ');
  const problems = [];

  console.log(`LAN IP        ${ip} (${lan.name})`);
  console.log(`Metro         ${metroUrl}   in BDH's launcher: "Enter URL manually"`);
  console.log(`API           ${apiUrl}   EXPO_PUBLIC_API_BASE_URL in .env.local`);
  console.log(`Dev link      exp+bdh-app://?__expo_url=${encodeURIComponent(metroUrl)}`);
  console.log('');

  const stackOk = stack.status === 200;
  console.log(`[${mark(stackOk)}] test stack answers on 127.0.0.1:${API_PORT}   ${stackOk ? '' : `(${stack.error ?? `HTTP ${stack.status}`})`}`);
  if (!stackOk) problems.push('Start the test stack in the website repo: PARITY_NEXT_PORT=3100 npm run parity:serve');

  const phoneOk = phone.status === 200;
  const phoneNote = phoneOk
    ? ''
    : phone.proxy === 'test-stack-not-running'
      ? '(the forwarder runs, but the test stack behind it does not)'
      : phone.status === 0
        ? '(nothing answers: run npm run api:lan)'
        : `(HTTP ${phone.status})`;
  console.log(`[${mark(phoneOk)}] the phone's API address answers: ${apiUrl}/api/health   ${phoneNote}`);
  if (!phoneOk && phone.status === 0) problems.push('Make the stack answer on the Wi-Fi address: npm run api:lan (its own terminal)');

  const count = products.status === 200 ? productCount(products.body) : null;
  const productsOk = products.status === 200 && count !== null;
  console.log(
    `[${mark(productsOk)}] products: GET ${apiUrl}/api/products?page=1&perPage=20   ${
      productsOk
        ? `HTTP 200, ${count} on the first page${count === 0 ? ' (an empty catalog: Home shows "No products found")' : ''}`
        : products.status
          ? `HTTP ${products.status}`
          : `(${products.error ?? 'no answer'})`
    }`,
  );

  console.log(`[${mark(metro)}] Metro on ${ip}:${METRO_PORT}          (npm start)`);
  if (!metro) problems.push('Start Metro: npm start');

  const envOk = configured === apiUrl;
  console.log(`[${mark(envOk)}] .env.local EXPO_PUBLIC_API_BASE_URL = ${configured ?? '(not set)'}`);
  if (!envOk) {
    if (configured && /\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)\b/.test(configured)) {
      problems.push(`${configured} is this computer only (or the emulator): the phone can't reach it. Run npm run lan:env, then npm start -- --clear`);
    } else {
      problems.push(`The app is set to ${configured ?? 'nothing'}, but this computer is now ${apiUrl}. Run npm run lan:env, then npm start -- --clear`);
    }
  }

  console.log('');
  if (problems.length > 0) {
    console.log('To fix:');
    for (const problem of problems) console.log(`  - ${problem}`);
    console.log('');
  }
  console.log('These checks run on this computer, so they pass even if the firewall blocks the phone. From the phone,');
  console.log(
    `open ${metroUrl}/status and ${apiUrl}/api/health in its browser: both must answer (the firewall must allow 8081 and 3100, and 4014 to pay on the PayFast mock).`,
  );

  if (process.argv.includes('--write')) {
    const file = writeEnvLocal(root, apiUrl);
    console.log(`\nWrote EXPO_PUBLIC_API_BASE_URL=${apiUrl} to ${path.relative(root, file)}. Restart Metro: npm start -- --clear`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
