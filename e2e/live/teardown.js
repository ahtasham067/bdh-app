// After the whole live run: the stack back to its seed, so no test city or flat delivery charge is left
// for the website's own flows. Only when a file of this run reset it (e2e/live/marker.js), with the API
// and the control server still on this computer and the API answering as the store's. Plain Node.
const { existsSync, rmSync } = require('node:fs');

const { RESET_MARKER } = require('./marker');

const LOCAL = ['127.0.0.1', 'localhost'];

module.exports = async function teardown() {
  if (!existsSync(RESET_MARKER)) return;
  rmSync(RESET_MARKER, { force: true });
  const api = (process.env.LIVE_API_BASE_URL ?? 'http://127.0.0.1:3100').replace(/\/+$/, '');
  const control = (process.env.LIVE_CONTROL_URL ?? 'http://127.0.0.1:4012').replace(/\/+$/, '');
  if (![api, control].every((address) => LOCAL.includes(new URL(address).hostname))) return;
  try {
    const health = await fetch(`${api}/api/health`, { headers: { Accept: 'application/json' } });
    if (!(await health.text()).includes('Stationery Store API')) return;
    await fetch(`${control}/reset`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  } catch {
    // The stack is already gone: nothing to leave behind.
  }
};
