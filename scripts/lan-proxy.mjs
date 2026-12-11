// Makes the website's local test stack reachable from the phone over Wi-Fi.
// The stack (PARITY_NEXT_PORT=3100 npm run parity:serve) listens on 127.0.0.1 by default (the website's
// PARITY_NEXT_HOST=0.0.0.0 opens it to the network instead); this forwards http://<LAN IP>:3100 to
// http://127.0.0.1:3100. It listens on the LAN address only (not 0.0.0.0) and passes bytes through
// unchanged. When the stack isn't running it answers 502 with a JSON message instead of dropping the
// connection, so the app says the shop can't be reached (not "check your internet connection") and
// this terminal says what to start.
//   npm run api:lan      (Ctrl+C to stop)
import { Buffer } from 'node:buffer';
import net from 'node:net';

import { API_PORT, lanAddress } from './lan.mjs';

const lan = lanAddress();
if (!lan) {
  console.error('No Wi-Fi or Ethernet address found. Connect this computer to the same network as the phone.');
  process.exit(1);
}

const STACK_DOWN = JSON.stringify({
  message: "The website's test stack isn't running on this computer. Start it in the website repo: PARITY_NEXT_PORT=3100 npm run parity:serve",
  code: 'test_stack_not_running',
});

/** A whole HTTP answer, for when there is no stack to answer. */
export function stackDownResponse() {
  return [
    'HTTP/1.1 502 Bad Gateway',
    'Content-Type: application/json',
    `Content-Length: ${Buffer.byteLength(STACK_DOWN)}`,
    'X-Lan-Proxy: test-stack-not-running',
    'Connection: close',
    '',
    STACK_DOWN,
  ].join('\r\n');
}

/**
 * Answers 502 once the phone's request headers are in (reading them first: closing a socket with unread
 * data makes Linux reset it, and the phone would see no answer at all). Later bytes are read and dropped.
 */
function answerStackDown(client) {
  let seen = '';
  let answered = false;
  const answer = () => {
    if (answered) return;
    answered = true;
    client.end(stackDownResponse());
  };
  client.on('data', (chunk) => {
    seen += chunk.toString('latin1');
    if (seen.includes('\r\n\r\n')) setTimeout(answer, 20);
  });
  setTimeout(answer, 500).unref();
}

let warnedAt = 0;

function warnStackDown(error) {
  // At most once a minute, however many requests the phone retries.
  if (Date.now() - warnedAt < 60_000) return;
  warnedAt = Date.now();
  console.warn(
    `The phone asked for the API, but nothing answers on 127.0.0.1:${API_PORT} (${error.code ?? error.message}). ` +
      'Start the test stack in the website repo: PARITY_NEXT_PORT=3100 npm run parity:serve',
  );
}

export function startForwarder(address = lan.address) {
  const server = net.createServer((client) => {
    const upstream = net.connect({ host: '127.0.0.1', port: API_PORT });
    let connected = false;
    upstream.once('connect', () => {
      connected = true;
      client.pipe(upstream).pipe(client);
    });
    upstream.on('error', (error) => {
      if (!connected) {
        warnStackDown(error);
        answerStackDown(client);
        return;
      }
      client.destroy();
    });
    client.on('error', () => upstream.destroy());
    client.on('close', () => upstream.destroy());
  });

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
  return server;
}

startForwarder();
