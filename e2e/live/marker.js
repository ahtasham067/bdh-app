// The file that says this run reset the stack (e2e/live/stack.ts writes it after a reset): the final
// reset (teardown.js) happens only then. globalSetup.js removes one left by a run that crashed.
const os = require('node:os');
const path = require('node:path');

module.exports = { RESET_MARKER: path.join(os.tmpdir(), 'bdh-app-live-e2e-reset') };
