// Before the live run: no marker from an earlier run (e2e/live/marker.js).
const { rmSync } = require('node:fs');

const { RESET_MARKER } = require('./marker');

module.exports = async function globalSetup() {
  rmSync(RESET_MARKER, { force: true });
};
