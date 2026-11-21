// Makes the website's local test stack reachable from the phone over Wi-Fi.
// The stack (PARITY_NEXT_PORT=3100 npm run parity:serve) listens on 127.0.0.1 only until the website's
// M0a adds PARITY_NEXT_HOST; this forwards http://<LAN IP>:3100 to http://127.0.0.1:3100 meanwhile.
// It listens on the LAN address only (not 0.0.0.0) and passes bytes through unchanged.
//   npm run api:lan      (Ctrl+C to stop)
import net from 'node:net';

import { API_PORT, lanAddress } from './lan.mjs';

const lan = lanAddress();
if (!lan) {
  console.error('No Wi-Fi or Ethernet address found. Connect this computer to the same network as the phone.');
  process.exit(1);
}

const server = net.createServer((client) => {
  const upstream = net.connect({ host: '127.0.0.1', port: API_PORT });
  client.pipe(upstream).pipe(client);
  const close = () => {
    client.destroy();
    upstream.destroy();
  };
  client.on('error', close);
  upstream.on('error', close);
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.log(`${lan.address}:${API_PORT} is already in use: the test stack may already listen on all addresses, so this forwarder isn't needed.`);
    process.exit(0);
  }
  throw error;
});

server.listen(API_PORT, lan.address, () => {
  console.log(`Forwarding http://${lan.address}:${API_PORT} -> http://127.0.0.1:${API_PORT} (the test stack). Ctrl+C to stop.`);
});
