// After the whole live run: the stack back to its seed, so no test city or flat delivery charge is left
// for the website's own flows. Runs in plain Node (its own fetch); only ever on this computer.
module.exports = async function teardown() {
  const control = (process.env.LIVE_CONTROL_URL ?? 'http://127.0.0.1:4012').replace(/\/+$/, '');
  if (!['127.0.0.1', 'localhost'].includes(new URL(control).hostname)) return;
  try {
    await fetch(`${control}/reset`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  } catch {
    // The stack is already gone: nothing to leave behind.
  }
};
