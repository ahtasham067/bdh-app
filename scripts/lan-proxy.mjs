// Makes the website's local test stack reachable from the phone over Wi-Fi.
// The stack (PARITY_NEXT_PORT=3100 npm run parity:serve) listens on 127.0.0.1 by default (the website's
// PARITY_NEXT_HOST=0.0.0.0 opens it to the network instead); this forwards http://<LAN IP>:3100 to
// http://127.0.0.1:3100. It listens on the LAN address only (not 0.0.0.0) and passes the answers through
// unchanged. When the stack isn't running it answers 502 with a JSON message instead of dropping the
// connection, so the app says the shop can't be reached (not "check your internet connection") and
// this terminal says what to start.
// Paying online: the stack's PayFast mock is on 127.0.0.1:4014, which on the phone is the phone itself.
// So the mock is forwarded too (http://<LAN IP>:4014), and in its answers and in the website's payment
// pages (/payment/...) the stack's own addresses are changed to the LAN ones. Nothing else is changed; the
// real sandbox needs none of it.
//   npm run api:lan      (Ctrl+C to stop)
import { Buffer } from 'node:buffer';
import http from 'node:http';

import { API_PORT, lanAddress } from './lan.mjs';

const PAYFAST_PORT = 4014;

const lan = lanAddress();
if (!lan) {
  console.error('No Wi-Fi or Ethernet address found. Connect this computer to the same network as the phone.');
  process.exit(1);
}

const STACK_DOWN = JSON.stringify({
  message: "The website's test stack isn't running on this computer. Start it in the website repo: PARITY_NEXT_PORT=3100 npm run parity:serve",
  code: 'test_stack_not_running',
});

let warnedAt = 0;

function warnStackDown(port, error) {
  // At most once a minute, however many requests the phone retries.
  if (Date.now() - warnedAt < 60_000) return;
  warnedAt = Date.now();
  console.warn(
    `The phone asked for the test stack, but nothing answers on 127.0.0.1:${port} (${error.code ?? error.message}). ` +
      'Start the test stack in the website repo: PARITY_NEXT_PORT=3100 npm run parity:serve',
  );
}

/** The stack's own addresses in a text, as the phone reaches them. */
const forPhone = (text, address) =>
  [API_PORT, PAYFAST_PORT].reduce((out, port) => out.replaceAll(`http://127.0.0.1:${port}`, `http://${address}:${port}`), text);

/** Headers about one connection, which are never passed on. */
const HOP = new Set(['connection', 'keep-alive', 'transfer-encoding']);

/** Forwards every request to `port` on this computer; the answers `changes` picks get the phone's addresses. */
function forwarder(port, address, changes) {
  return http.createServer((request, response) => {
    const change = changes(request.url ?? '/');
    const headers = Object.fromEntries(Object.entries(request.headers).filter(([name]) => !HOP.has(name)));
    if (change) delete headers['accept-encoding']; // a page to change comes as plain text
    const upstream = http.request({ host: '127.0.0.1', port, method: request.method, path: request.url, headers }, (answer) => {
      const passed = Object.entries(answer.headers).filter(([name]) => !HOP.has(name) && !(change && name === 'content-length'));
      if (!change) {
        response.writeHead(answer.statusCode ?? 502, Object.fromEntries(passed));
        answer.on('error', () => response.destroy());
        answer.pipe(response);
        return;
      }
      const chunks = [];
      answer.on('data', (chunk) => chunks.push(chunk));
      answer.on('error', () => response.destroy());
      answer.on('end', () => {
        const body = Buffer.from(forPhone(Buffer.concat(chunks).toString('utf8'), address), 'utf8');
        const changed = passed.map(([name, value]) => [name, typeof value === 'string' ? forPhone(value, address) : value]);
        response.writeHead(answer.statusCode ?? 502, { ...Object.fromEntries(changed), 'content-length': body.length });
        response.end(body);
      });
    });
    upstream.on('error', (error) => {
      if (response.headersSent || response.destroyed) {
        response.destroy();
        return;
      }
      warnStackDown(port, error);
      request.resume(); // read what the phone still sends, or it would see no answer
      response.writeHead(502, {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(STACK_DOWN),
        'X-Lan-Proxy': 'test-stack-not-running',
        Connection: 'close',
      });
      response.end(STACK_DOWN);
    });
    response.on('close', () => upstream.destroy()); // the phone gave up
    request.pipe(upstream);
  });
}

function startForwarder(address) {
  const server = forwarder(API_PORT, address, (url) => url.startsWith('/payment/'));
  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.log(`${address}:${API_PORT} is already in use: the test stack may already listen on all addresses, so this forwarder isn't needed.`);
      process.exit(0);
    }
    throw error;
  });
  server.listen(API_PORT, address, () => {
    console.log(`Forwarding http://${address}:${API_PORT} -> http://127.0.0.1:${API_PORT} (the test stack). Ctrl+C to stop.`);
  });
}

function startMockForwarder(address) {
  const server = forwarder(PAYFAST_PORT, address, () => true);
  // Something else on that port: ordering still works, only the mock's page can't be opened from the phone.
  server.on('error', (error) => console.warn(`The PayFast mock isn't forwarded (${error.code ?? error.message}): paying online won't open on the phone.`));
  server.listen(PAYFAST_PORT, address);
}

startForwarder(lan.address);
startMockForwarder(lan.address);
