// Runs the Maestro smoke flow on the development build, with Metro on this computer reached over Wi-Fi.
// Maestro drives the phone through Android's Wireless debugging (README "Maestro on the phone").
import { spawnSync } from 'node:child_process';

import { lanAddress, METRO_PORT } from './lan.mjs';

const lan = lanAddress();
if (!lan) {
  console.error('No Wi-Fi or Ethernet address found.');
  process.exit(1);
}
const result = spawnSync('maestro', ['test', '-e', `METRO_URL=http://${lan.address}:${METRO_PORT}`, 'maestro/smoke-dev.yaml'], { stdio: 'inherit' });
process.exit(result.status ?? 1);
