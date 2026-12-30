// The website's test stack (in the website repository: PARITY_NEXT_PORT=3100 npm run parity:serve):
// the API on EXPO_PUBLIC_API_BASE_URL (jest.env.ts, or LIVE_API_BASE_URL) and its control server
// (LIVE_CONTROL_URL), which resets the seed data and reads what the mocks received (emails, WhatsApp
// messages, pushes). Local test data only: the stack never talks to the real Leopards, PayFast,
// WhatsApp, Expo or Resend, and nothing here runs unless both are on this computer.
import { writeFileSync } from 'node:fs';

import { appHeaders } from '@/api/http';
import { env } from '@/config/env';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- shared with the plain-Node teardown
const { RESET_MARKER } = require('./marker') as { RESET_MARKER: string };

export const CONTROL = (process.env.LIVE_CONTROL_URL ?? 'http://127.0.0.1:4012').replace(/\/+$/, '');

const LOOPBACK = ['127.0.0.1', 'localhost'];
const START = 'Start it in the website repository: PARITY_NEXT_PORT=3100 npm run parity:serve';

/** The test cities (the stack's rules: names letters and spaces, ids letters, digits and dashes). */
export const CITIES = [
  { id: 'live-lahore', name: 'Live Lahore' },
  { id: 'live-multan', name: 'Live Multan' },
];
/** The flat delivery charge to every test city. */
export const FLAT_CHARGE = 250;

let made = 0;
const stamp = Date.now();

/** A fresh email address for this run. */
export const freshEmail = (who: string) => `live-${who}-${stamp.toString(36)}-${(made += 1)}@example.com`;

/** A fresh mobile number for this run (03 and 9 digits: guest orders and tracking read it as a mobile). */
export const freshPhone = () => `03${String(stamp % 1e7).padStart(7, '0')}${String((made += 1) % 100).padStart(2, '0')}`;

async function control<T>(route: string, body?: unknown): Promise<T> {
  const response = await fetch(`${CONTROL}${route}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`control ${route}: HTTP ${response.status}: ${await response.text()}`);
  return (await response.json()) as T;
}

/**
 * Stops the run unless the stack answers on this computer: its health check names the store's API, and
 * the API and the control server are both local. A reset is never sent anywhere else.
 */
export async function requireStack(): Promise<void> {
  const api = env.apiBaseUrl ?? '(none)';
  const hosts = [api, CONTROL].map((address) => {
    try {
      return new URL(address).hostname;
    } catch {
      return address;
    }
  });
  if (!hosts.every((host) => LOOPBACK.includes(host))) {
    throw new Error(`Live runs use a stack on this computer only; the API is ${api} and the control server ${CONTROL}.`);
  }
  let answer = '';
  try {
    const response = await fetch(`${api}/api/health`, { headers: appHeaders() });
    answer = response.ok ? JSON.stringify(await response.json()) : `HTTP ${response.status}`;
  } catch (error) {
    answer = error instanceof Error ? error.message : String(error);
  }
  if (!answer.includes('Stationery Store API')) throw new Error(`The test stack doesn't answer at ${api}/api/health (${answer}). ${START}`);
}

/**
 * The seed data back, the mocks emptied, then the test cities and the flat charge (in that order: the
 * reset empties the city list and the rate card). Give the hook calling it a long timeout.
 */
export async function freshStack(): Promise<void> {
  await requireStack();
  await control('/reset', {});
  writeFileSync(RESET_MARKER, new Date().toISOString());
  await control('/courier-cities', { cities: CITIES });
  await control('/delivery/flat', { charge: FLAT_CHARGE });
}

/** The brands replaced by `count` new ones ("Brand 001"…) sharing every live product. */
export const showBrands = (count: number) => control('/brands', { count });

export interface MockEmail {
  from?: string;
  to?: string | string[];
  subject?: string;
  replyTo?: string | string[];
  html?: string;
}
export const emails = () => control<MockEmail[]>('/emails');
export const emailsTo = async (address: string) => (await emails()).filter((email) => [email.to ?? []].flat().includes(address));

export const whatsappMessages = () => control<{ to: string; type: string }[]>('/whatsapp');

export interface MockDevice {
  token: string;
  platform: string;
  userId: number | null;
  appVersion: string | null;
  orders: number[];
}
export const pushDevices = () => control<MockDevice[]>('/push/devices');

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Asks until `ready` holds (things the stack sends after answering: WhatsApp, pushes). */
export async function eventually<T>(read: () => Promise<T>, ready: (value: T) => boolean, timeoutMs = 10_000): Promise<T> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (ready(value) || Date.now() > until) return value;
    await pause(250);
  }
}

/** Waits long enough for anything sent after an answer to have arrived (to check that nothing more did). */
export const settle = () => pause(2_000);

// --- The PayFast mock ----------------------------------------------------------------------------

export const PAYFAST_MOCK = 'http://127.0.0.1:4014';

/** Node's own fetch (e2e/live/environment.js), for pages, which aren't the API's answers. Local only. */
const browse = async (url: string, init?: RequestInit): Promise<Response> => {
  if (!LOOPBACK.includes(new URL(url).hostname)) throw new Error(`Live runs reach this computer only, not ${url}`);
  return (globalThis as unknown as { __nodeFetch: { fetch: typeof fetch } }).__nodeFetch.fetch(url, init);
};
const form = (fields: Record<string, string>): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams(fields).toString(),
  redirect: 'manual',
});
const unescape = (html: string) =>
  html
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/**
 * What the phone's browser does with a payment's link: opens the website's page, posts its form to
 * PayFast's (the mock) and, unless `outcome` is null (closed there), presses a button. With `closed`, the
 * browser never comes back to the website. Returns the app link of the return page, if it got there.
 */
export async function atPayFast(link: string, outcome: 'paid' | 'pending' | 'declined' | 'cancelled' | null, { closed = false } = {}): Promise<string | null> {
  const { pathname, search } = new URL(link);
  const opening = await browse(`${env.apiBaseUrl}${pathname}${search}`);
  const html = await opening.text();
  if (opening.status !== 200) throw new Error(`${pathname}: HTTP ${opening.status}`);
  const action = unescape(/<form method="post" action="([^"]+)"/.exec(html)?.[1] ?? '');
  const fields = Object.fromEntries(
    [...html.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)].map(([, name, value]) => [name, unescape(value)]),
  );
  const hosted = await browse(action, form(fields));
  if (hosted.status !== 200) throw new Error(`PayFast's page: HTTP ${hosted.status}`);
  if (!outcome) return null;
  const decided = await browse(`${PAYFAST_MOCK}/mock/decide`, form({ basket: fields.BASKET_ID, outcome }));
  if (closed) return null;
  const back = await (await browse(decided.headers.get('location') ?? '')).text();
  return /href="(bdh:\/\/[^"]+)"/.exec(back)?.[1] ?? null;
}

const mock = (path: string, body: unknown) => browse(`${PAYFAST_MOCK}${path}`, { method: 'POST', body: JSON.stringify(body) });
/** PayFast's notices to the website lost (or not). */
export const loseNotices = (skipNotice: boolean) => mock('/mock/options', { skipNotice });
/** A pending payment finishes at the bank: paid, or refused with a code. */
export const settlePayment = (basket: string, code?: string) => mock('/mock/settle', { basket, ...(code && { code }) });
/** The order's 30 minutes are over. */
export const timeIsUp = (orderId: string) => control('/payments/overdue', { orderId: Number(orderId) });

/** The order as the shop's admin sees it (the seed's owner account): its status, payment and attempts. */
export async function adminOrder(orderId: string): Promise<{ status: string; payment: { status: string; attempts: { reference: string; status: string }[] } }> {
  const headers = { 'Content-Type': 'application/json' };
  const login = await browse(`${env.apiBaseUrl}/api/admin/login`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ username: 'owner', password: 'owner12345' }),
  });
  const { token } = (await login.json()) as { token?: string };
  const answer = await browse(`${env.apiBaseUrl}/api/admin/orders/${orderId}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!answer.ok) throw new Error(`admin order ${orderId}: login ${login.status}, order ${answer.status}`);
  return (await answer.json()) as Awaited<ReturnType<typeof adminOrder>>;
}
