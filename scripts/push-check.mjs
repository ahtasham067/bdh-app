// A live check of order updates against the website's test stack (M5; README "Check M5 on the phone").
// It sends the requests the app sends (src/push/register.ts) with stand-in Expo tokens, moves an order
// through every event as staff would, and reads the push mock's control server: each event reaches the
// phone once, on the "order-updates" channel, grouped by order, with the order's link; a guest's order
// is followed only with its guest token; unsubscribing removes the phone. Never Expo: the stack's mock.
//
// Run the stack first (in ../bdh: PARITY_NEXT_PORT=3100 npm run parity:serve), then: npm run push:check
// At its end the stack goes back to its seed (the control server's /reset, as e2e/live/teardown.js), so
// the orders it placed don't stay behind for the website's own tests; only on this computer, and only a
// stack that answers as the store. Local data made on the stack, the cities given by hand included, goes.
// The seeded accounts' passwords come from the website's scripts/dev/accounts.ts (BDH_REPO, default
// ../bdh) and are never printed; tokens are printed masked.
import { randomUUID } from 'node:crypto';
import path from 'node:path';

const BASE = (process.env.PUSH_CHECK_BASE ?? 'http://127.0.0.1:3100').replace(/\/+$/, '');
const CONTROL = (process.env.PUSH_CHECK_CONTROL ?? 'http://127.0.0.1:4012').replace(/\/+$/, '');
const BDH = process.env.BDH_REPO ?? path.resolve(import.meta.dirname, '../../bdh');

// Node 22.18+ strips the types of the website's TypeScript module.
const { SEED_PASSWORDS } = await import(path.join(BDH, 'scripts/dev/accounts.ts'));

const stamp = Date.now().toString(36);
const CUSTOMER_PHONE = `ExponentPushToken[pushcheck-ali-${stamp}]`;
const GUEST_PHONE = `ExponentPushToken[pushcheck-guest-${stamp}]`;
const masked = (text) => String(text).replace(/(Expo(?:nent)?PushToken)(\[|%5B)([^\]%]{0,4})[^\]%]*(\]|%5D)?/gi, '$1[$3…]');

const LOCAL = ['127.0.0.1', 'localhost'];

const rows = [];
let failures = 0;
function check(what, ok, detail = '') {
  rows.push(`${ok ? 'ok  ' : 'FAIL'}  ${what}${detail ? `  (${masked(detail)})` : ''}`);
  if (!ok) failures += 1;
}

async function api(method, route, { body, bearer, idempotent = false } = {}) {
  const response = await fetch(`${BASE}${route}`, {
    method,
    headers: {
      Accept: 'application/json',
      'X-App-Platform': 'android',
      'X-App-Version': '1.0.0',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      ...(idempotent ? { 'Idempotency-Key': randomUUID() } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) throw new Error(masked(`${method} ${route} -> HTTP ${response.status} ${String(text).slice(0, 200)}`));
  return data;
}

const control = async (route, method = 'GET') => {
  const response = await fetch(`${CONTROL}${route}`, { method });
  if (!response.ok) throw new Error(`control ${method} ${route} -> HTTP ${response.status}`);
  return response.json();
};

/** The pushes one phone got for one order, once `count` arrived and a moment passed (each event once). */
async function pushesFor(token, orderId, count) {
  const mine = async () => (await control('/push')).filter((push) => push.to === token && push.data?.orderId === orderId);
  const until = Date.now() + 15000;
  while ((await mine()).length < count && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 300));
  await new Promise((resolve) => setTimeout(resolve, 800));
  return mine();
}

function checkShape(pushes, orderId, url) {
  const thread = `order-${orderId}`;
  const right = pushes.every(
    (push) =>
      push.data.url === url &&
      push.channelId === 'order-updates' &&
      push.tag === thread &&
      push.threadId === thread &&
      push.sound === 'default' &&
      push.priority === 'high',
  );
  check(`each push: data.url ${url}, channel order-updates, tag and thread ${thread}`, right);
}

/** The stack back to its seed: a skipped reset says why; a reset that fails is a failure of the run. */
async function resetStack() {
  const what = 'the stack back to its seed (POST /reset)';
  let local = false;
  try {
    local = [BASE, CONTROL].every((address) => LOCAL.includes(new URL(address).hostname));
  } catch {
    // A malformed address: the run has failed on it already.
  }
  if (!local) {
    rows.push('note  the stack was not reset: the API or the control server is not on this computer');
    return;
  }
  try {
    const health = await fetch(`${BASE}/api/health`, { headers: { Accept: 'application/json' } });
    if (!(await health.text()).includes('Stationery Store API')) {
      rows.push("note  the stack was not reset: /api/health doesn't answer as the store");
      return;
    }
  } catch (error) {
    rows.push(`note  the stack was not reset: /api/health doesn't answer (${error instanceof Error ? error.message : String(error)})`);
    return;
  }
  try {
    const response = await fetch(`${CONTROL}/reset`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    check(what, response.ok, response.ok ? '' : `HTTP ${response.status} ${(await response.text()).slice(0, 200)}`);
  } catch (error) {
    check(what, false, error instanceof Error ? error.message : String(error));
  }
}

try {
  await api('GET', '/api/health');
} catch (error) {
  console.error(`The test stack doesn't answer at ${BASE} (${error.message}). Start it in ../bdh: PARITY_NEXT_PORT=3100 npm run parity:serve`);
  process.exit(1);
}

try {
  const config = await api('GET', '/api/app/config?platform=android&version=1.0.0');
  check('GET /api/app/config says flags.push: true (the stack sends to its mock)', config?.flags?.push === true);

  // A customer's phone: registered with the bearer token (as after a login).
  const ali = await api('POST', '/api/auth/user-login', { body: { emailOrPhone: 'ali@example.com', password: SEED_PASSWORDS.users[1] } });
  const registered = await api('POST', '/api/push/devices', { body: { token: CUSTOMER_PHONE, platform: 'android', appVersion: '1.0.0' }, bearer: ali.token });
  check('ali@example.com registers this phone', registered?.registered === true && registered.orders === 0, CUSTOMER_PHONE);

  const products = await api('GET', '/api/products?perPage=10');
  const product = (products.products ?? []).find((entry) => entry.inStock !== false);
  if (!product) throw new Error('No product in stock on the test stack.');
  const item = { id: product.id, product_id: product.id, quantity: 1 };
  // The mock courier delivers to Sahiwal (its own id 1); the stack starts without cities after a restart.
  const listed = async () => {
    const answer = await api('GET', '/api/cities');
    return (Array.isArray(answer) ? answer : (answer?.cities ?? [])).map((entry) => (typeof entry === 'string' ? entry : entry.name));
  };
  let gaveCities = false;
  if (!(await listed()).includes('Sahiwal')) {
    const given = await fetch(`${CONTROL}/courier-cities`, { method: 'POST', body: JSON.stringify({ cities: [{ id: '1', name: 'Sahiwal' }] }) });
    if (!given.ok) throw new Error(`control POST /courier-cities -> HTTP ${given.status}`);
    gaveCities = true;
  }
  const city = 'Sahiwal';
  const address = { address: 'House 1, Street 2', city };

  const placed = await api('POST', '/api/orders', {
    bearer: ali.token,
    idempotent: true,
    body: {
      items: [item],
      shippingAddress: { name: 'Ali Customer', email: 'ali@example.com', phone: '03001234567', ...address },
      paymentMethod: 'cod',
      deliveryType: 'delivery',
    },
  });
  const orderId = String(placed.orderId);

  const admin = await api('POST', '/api/admin/login', { body: { username: 'superadmin', password: SEED_PASSWORDS.admin_users[1] } });
  await api('POST', `/api/admin/orders/${orderId}/delivery-charge`, { bearer: admin.token, body: { deliveryCharges: 150 } });
  await api('POST', `/api/admin/orders/${orderId}/delivery-charge`, { bearer: admin.token, body: { deliveryCharges: 150 } }); // corrected: no second push
  for (const status of ['approved', 'approved', 'on-the-way', 'delivered'])
    await api('PUT', `/api/orders/${orderId}`, { bearer: admin.token, body: { status } });

  const pushes = await pushesFor(CUSTOMER_PHONE, orderId, 5);
  const bodies = pushes.map((push) => push.body);
  const expected = [
    new RegExp(`^Order #${orderId} placed\\. Total ₨[\\d,.]+ \\(cash on delivery\\)\\.$`),
    new RegExp(`^Delivery for order #${orderId} is ₨150\\. Total ₨[\\d,.]+\\.$`),
    new RegExp(`^Order #${orderId} is confirmed\\.$`),
    new RegExp(`^Order #${orderId} is on the way\\.`),
    new RegExp(`^Order #${orderId} was delivered\\. Thank you!$`),
  ];
  for (const [index, pattern] of expected.entries()) {
    const matching = bodies.filter((body) => pattern.test(body));
    check(
      `order #${orderId}: ${['placed', 'delivery_charge_set', 'confirmed', 'on_the_way', 'delivered'][index]} sent once`,
      matching.length === 1,
      matching[0] ?? `got ${matching.length}`,
    );
  }
  check(`order #${orderId}: 5 pushes in all, nothing twice`, pushes.length === 5, `got ${pushes.length}`);
  checkShape(pushes, orderId, `/orders/${orderId}`);

  // A guest's phone: the guest order linked with its guest token (as after a guest order).
  const guestOrder = await api('POST', '/api/orders', {
    idempotent: true,
    body: {
      guest: true,
      items: [item],
      shippingAddress: { name: 'Push Check Guest', phone: '0300 1112223', ...address },
      paymentMethod: 'cod',
      deliveryType: 'delivery',
    },
  });
  const guestId = String(guestOrder.orderId);
  const wrong = await api('POST', '/api/push/devices', {
    body: { token: GUEST_PHONE, platform: 'android', guestOrders: [{ orderId: guestId, guestToken: 'x'.repeat(43) }] },
  });
  check('a wrong guest token links nothing', wrong?.orders === 0);
  const linked = await api('POST', '/api/push/devices', {
    body: { token: GUEST_PHONE, platform: 'android', appVersion: '1.0.0', guestOrders: [{ orderId: guestId, guestToken: guestOrder.guestToken }] },
  });
  check(`the guest's phone follows order #${guestId}`, linked?.orders === 1, GUEST_PHONE);
  const devices = await control('/push/devices');
  check(
    'the mock lists the guest phone with its order',
    devices.some((device) => device.token === GUEST_PHONE && (device.orders ?? []).map(String).includes(guestId)),
  );
  await api('PUT', `/api/orders/${guestId}`, { bearer: admin.token, body: { status: 'approved' } });
  const guestPushes = await pushesFor(GUEST_PHONE, guestId, 1);
  check(
    `guest order #${guestId}: confirmed sent once`,
    guestPushes.length === 1 && guestPushes[0].body === `Order #${guestId} is confirmed.`,
    guestPushes[0]?.body ?? 'none',
  );
  checkShape(guestPushes, guestId, `/order-confirmation/${guestId}`);

  // Logout: the app unsubscribes the phone (the token URL-encoded), then ends the session.
  const gone = await api('DELETE', `/api/push/devices/${encodeURIComponent(CUSTOMER_PHONE)}`);
  await api('POST', '/api/auth/logout', { bearer: ali.token });
  check('logout: DELETE answers {}', gone && Object.keys(gone).length === 0);
  check('logout: the phone is no longer registered', !(await control('/push/devices')).some((device) => device.token === CUSTOMER_PHONE));
  await api('DELETE', `/api/push/devices/${encodeURIComponent(GUEST_PHONE)}`);
  if (gaveCities) await fetch(`${CONTROL}/courier-cities/clear`, { method: 'POST' });
} catch (error) {
  check('the run', false, error instanceof Error ? error.message : String(error));
} finally {
  await resetStack();
}

console.log(rows.join('\n'));
console.log(failures === 0 ? '\nPush check passed.' : `\nPush check: ${failures} failed.`);
process.exit(failures === 0 ? 0 : 1);
