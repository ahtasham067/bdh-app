// Crash and error reporting (NON_FUNCTIONAL "Crash and error reporting"): Sentry, on only when the
// build has a DSN (EXPO_PUBLIC_SENTRY_DSN). No personal data leaves the phone: tokens, names, email
// addresses, phone numbers, addresses, Authorization headers, request and response bodies, query
// strings, URL fragments, push tokens and the text of what was touched are removed before an error,
// a transaction (timing data) or a breadcrumb is sent. A report carries no customer: at most Sentry's
// own random installation id, which the SDK copies from the native user. The website's privacy policy
// says so ("Crash reports"), and docs/plans/sentry-privacy.md has the details. Native crashes skip
// these hooks; Sentry's project settings (docs/spec/YOU_MUST_DO.md § 6) cover them.
import * as Sentry from '@sentry/react-native';
import * as Updates from 'expo-updates';
import type React from 'react';
import type { Breadcrumb, ErrorEvent, Event, TransactionEvent } from '@sentry/react-native';

import { ApiError, failureKind, NetworkError } from '@/api/errors';
import { env } from '@/config/env';
import { withoutPushTokens } from '@/push/token';

const FILTERED = '[Filtered]';

/** Keys whose values never leave the phone (Sentry's "Additional Sensitive Fields" too, docs/spec/YOU_MUST_DO.md § 6). */
const SENSITIVE_KEYS = new Set(
  ['token', 'refreshToken', 'guestToken', 'password', 'phone', 'phone_number', 'email', 'name', 'address', 'authorization', 'cookie', 'set-cookie'].map((key) =>
    key.toLowerCase(),
  ),
);

/** Breadcrumb and request fields that hold a body. */
const BODY_KEYS = new Set(['body', 'data', 'request_body', 'response_body', 'requestBody', 'responseBody']);

/** A request's query and fragment as the SDK records them apart from its URL (spans, network breadcrumbs). */
const QUERY_KEYS = new Set(['http.query', 'http.fragment']);

/** Keys holding a URL: the SDK's breadcrumbs (`url`) and spans (`url`, `http.url`, `url.full`). */
const URL_KEYS = new Set(['url', 'http.url', 'url.full']);

/** Breadcrumbs of a touch and of a rage tap (`TouchEventBoundary`): their label is what was on the screen. */
const TOUCH_CATEGORIES = new Set(['touch', 'ui.multiClick']);

/** Contexts the SDK fills about the device and the app (their `name` is the OS's or the device's). */
const SDK_CONTEXTS = new Set(['app', 'device', 'os', 'runtime', 'culture', 'trace', 'react_native_context', 'expo', 'profile', 'state']);

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Pakistani numbers as people type them: 03001234567, 0300-1234567, +92 300 1234567, 923001234567.
const PHONE = /(?:\+?92[\s-]?|0)3\d{2}[\s-]?\d{7}\b/g;

// An address or API path written into a message, with its query or fragment (`?search=pen`, `#t=<guest token>`).
const URL_TAIL = /((?:https?:\/\/|bdh:\/\/|\/api\/)[^\s?#]*)[?#][^\s]*/gi;
// A guest token in a fragment anywhere else (a bare path: `/order-confirmation/131#t=…`).
const GUEST_TOKEN = /([#&]t=)[^\s&]+/g;

/**
 * Free text with email addresses and phone numbers masked, addresses and API paths cut before their query
 * or fragment, and push tokens cut to their first 4 characters.
 */
export function scrubText(text: string): string {
  return withoutPushTokens(text.replace(URL_TAIL, '$1').replace(GUEST_TOKEN, `$1${FILTERED}`).replace(EMAIL, FILTERED).replace(PHONE, FILTERED));
}

/** A URL without its query and fragment (`?search=`, `#t=<guest token>`) or a push token in its path. */
export function scrubUrl(url: string): string {
  return withoutPushTokens(url.split(/[?#]/)[0]);
}

/** A copy with sensitive keys filtered, bodies dropped and URLs and strings cleaned, at any depth. */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (depth > 8) return FILTERED;
  if (typeof value === 'string') return scrubText(value);
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, depth + 1));
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    const lower = key.toLowerCase();
    if (SENSITIVE_KEYS.has(lower)) out[key] = FILTERED;
    else if (BODY_KEYS.has(key) || QUERY_KEYS.has(lower)) continue;
    else if (URL_KEYS.has(lower) && typeof item === 'string') out[key] = scrubUrl(item);
    else out[key] = scrubValue(item, depth + 1);
  }
  return out;
}

/**
 * A touch or a rage tap with what was on the screen left out: the SDK labels it with the touched element's
 * text (an address card shows a name), its accessibility label or its test id. What stays is code: the
 * components' names and files, and for a rage tap the count and the screen's route.
 */
function withoutTouchLabels(breadcrumb: Breadcrumb): Breadcrumb {
  const data = breadcrumb.data ?? {};
  const path = Array.isArray(data.path)
    ? data.path.map((entry: Record<string, unknown>) =>
        Object.fromEntries(Object.entries(entry ?? {}).filter(([key, value]) => ['name', 'element', 'file'].includes(key) && typeof value === 'string')),
      )
    : [];
  const root = path[0] as { name?: string; file?: string } | undefined;
  const where = root?.name ? `${root.name}${root.file ? ` (${root.file})` : ''}` : 'an element';
  return {
    ...breadcrumb,
    message: breadcrumb.category === 'touch' ? `Touch event within element: ${where}` : where,
    data: {
      path,
      ...(typeof data.clickCount === 'number' && { clickCount: data.clickCount }),
      ...(typeof data.route === 'string' && { route: scrubText(data.route) }),
    },
  };
}

export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  if (breadcrumb.category && TOUCH_CATEGORIES.has(breadcrumb.category)) return withoutTouchLabels(breadcrumb);
  const out: Breadcrumb = { ...breadcrumb };
  if (out.message) out.message = scrubText(out.message);
  if (out.data) out.data = scrubValue(out.data) as Breadcrumb['data'];
  return out;
}

/** What errors and transactions have in common: the user, the request, extras, contexts, breadcrumbs. */
function scrubShared<T extends Event>(event: T): T {
  const out: T = { ...event };
  // The native user (Sentry's installation id) is the only one there is: the app never sets one.
  if (out.user) out.user = out.user.id !== undefined ? { id: out.user.id } : undefined;
  if (out.request) {
    const { url, method } = out.request;
    out.request = { ...(url ? { url: scrubUrl(url) } : {}), ...(method ? { method } : {}) };
  }
  if (out.message) out.message = scrubText(out.message);
  if (out.extra) out.extra = scrubValue(out.extra) as Event['extra'];
  if (out.contexts) {
    out.contexts = Object.fromEntries(
      Object.entries(out.contexts).map(([key, context]) => [
        key,
        key === 'trace' ? scrubTraceContext(context) : SDK_CONTEXTS.has(key) ? context : scrubValue(context),
      ]),
    ) as Event['contexts'];
  }
  if (out.breadcrumbs) out.breadcrumbs = out.breadcrumbs.map(scrubBreadcrumb);
  return out;
}

/** The trace context: its ids and operation as they are, its `data` (the root span's attributes) scrubbed. */
function scrubTraceContext(context: unknown): unknown {
  if (!context || typeof context !== 'object') return context;
  const trace = context as Record<string, unknown>;
  return 'data' in trace ? { ...trace, data: scrubValue(trace.data) } : trace;
}

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  const out = scrubShared(event);
  if (out.exception?.values) {
    out.exception = { ...out.exception, values: out.exception.values.map((item) => (item.value ? { ...item, value: scrubText(item.value) } : item)) };
  }
  return out;
}

/**
 * Timing data (a transaction and its spans), which `beforeSend` never sees. A request's span holds its
 * whole address: the name `GET https://…/api/push/devices/<push token>`, and the query (`?search=<what was
 * typed>`) in `url`, `http.url`, `url.full` and `http.query` (@sentry/core `fetch.js`).
 */
export function scrubTransaction(event: TransactionEvent): TransactionEvent {
  const out = scrubShared(event);
  if (out.transaction) out.transaction = scrubText(out.transaction);
  if (out.spans) {
    out.spans = out.spans.map((span) => ({
      ...span,
      ...(span.description !== undefined && { description: scrubText(span.description) }),
      ...(span.data !== undefined && { data: scrubValue(span.data) as typeof span.data }),
    }));
  }
  return out;
}

let enabled = false;

/** About 1 in 10 uses send timing data (the privacy policy's words). */
export const TRACED_USE_RATE = 0.1;

/**
 * Sentry's sampler for one launch: every trace of a traced use, none of the others. `tracesSampleRate`
 * would draw again for each screen and the app start (each begins a trace), so a use with 7 screens
 * would send timing data about half the time.
 */
export function tracesSamplerFor(traced: boolean): () => number {
  return () => (traced ? 1 : 0);
}

/** Starts Sentry when the build has a DSN; returns whether it is on. */
export function initSentry(): boolean {
  if (!env.sentryDsn || enabled) return enabled;
  Sentry.init({
    dsn: env.sentryDsn,
    environment: env.appEnv,
    sendDefaultPii: false,
    // Decided once per launch: about 1 in 10 uses send timing data, all of their screens.
    tracesSampler: tracesSamplerFor(Math.random() < TRACED_USE_RATE),
    // The website doesn't trace: no API call needs the `sentry-trace` and `baggage` headers.
    tracePropagationTargets: [],
    attachScreenshot: false,
    attachViewHierarchy: false,
    beforeSend: (event) => scrubEvent(event),
    beforeSendTransaction: (event) => scrubTransaction(event),
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
  });
  // Which JavaScript is running: the build's own, or an EAS Update (its id), so a report names the
  // update that caused it (docs.expo.dev/guides/using-sentry).
  Sentry.setTags(updateTags());
  enabled = true;
  return enabled;
}

/** The EAS Update tags of every report: the update's id (none in development) and whether it is the build's own. */
export function updateTags(): Record<string, string> {
  return {
    'expo-update-id': Updates.updateId ?? 'none',
    'expo-is-embedded-update': String(Updates.isEmbeddedLaunch),
    'expo-channel': Updates.channel ?? 'none',
  };
}

export function sentryEnabled(): boolean {
  return enabled;
}

/** An API failure as a breadcrumb: status, path (no query) and the server's code, never the body. */
export function addApiBreadcrumb({ status, path, code, failure }: { status?: number; path: string; code?: string; failure?: string }): void {
  Sentry.addBreadcrumb({
    category: 'api',
    level: failure || (status ?? 0) >= 500 ? 'error' : 'warning',
    message: `${status ?? failure ?? 'failed'} ${path}`,
    data: { path, ...(status !== undefined ? { status } : {}), ...(code ? { code } : {}), ...(failure ? { failure } : {}) },
  });
}

/**
 * A screen's data that couldn't load (every query, src/offline/queryClient.ts). The Metro console shows
 * it in development; Sentry gets it, scrubbed, only when the fault is on the server's side (no server
 * answered while the phone was online, a timeout, a 5xx, or an answer the app can't read), never for
 * an offline phone or a refusal the customer reads. No body, no query string, no personal data.
 */
export function reportLoadFailure(error: unknown, family: string): void {
  const kind = failureKind(error);
  const status = error instanceof ApiError ? error.status : undefined;
  if (__DEV__ && process.env.NODE_ENV !== 'test') {
    console.log(`[load] ${family} failed: ${kind}${status ? ` (HTTP ${status})` : ''} - ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!enabled || kind === 'offline' || kind === 'refused' || kind === 'other') return;
  Sentry.captureMessage(`Load failed (${kind}): ${family}`, {
    level: 'warning',
    tags: { kind, family, ...(status !== undefined ? { status: String(status) } : {}), ...(error instanceof NetworkError ? { failure: error.kind } : {}) },
    fingerprint: ['load-failed', kind, family],
  });
}

/** Reports an unexpected failure the app recovers from (scrubbed like every event). */
export function reportError(error: unknown, where: string): void {
  Sentry.captureException(error, { tags: { where } });
}

/** Sends a test error (the developer menu's "Send Sentry test error"): proves that alerts reach the owner. */
export function sendTestError(): string | undefined {
  return Sentry.captureException(new Error(`Sentry test error from the BDH app (${env.appEnv})`));
}

/**
 * The root component, wrapped for Sentry's error boundary and app-start span only when Sentry is on. Its
 * touch breadcrumbs never read the touched element's text (scrubBreadcrumb drops any other label too).
 */
export function wrapRoot<P extends Record<string, unknown>>(component: React.ComponentType<P>): React.ComponentType<P> {
  return enabled ? Sentry.wrap(component, { touchEventBoundaryProps: { extractTextFromChildren: false } }) : component;
}
