// API failures and the words the customer reads (API_CONTRACT "Errors"; SCREENS "App-wide states").
// The body is read in the website's order (errors[], message, error, the status) by the vendored
// lib/client/errors.ts, so the app says exactly what the website says. Never shown or logged raw.
import { onlineManager } from '@tanstack/react-query';

import { ConfigError, NetworkError } from '@/api/http';
import { errorMessage, thrownErrorMessage, UserFacingError, type ErrorContext } from '@/lib/client/errors';

export { ConfigError, NetworkError, UserFacingError };
export type { ErrorContext };

/** Each error's parsed JSON body, for the message only: kept off the error object, so reporters never see it. */
const bodies = new WeakMap<ApiError, unknown>();

/** A response that wasn't 2xx. `path` has no query; the body stays out of logs and crash reports. */
export class ApiError extends Error {
  readonly status: number;
  readonly path: string;
  /** The server's `code` (`store_closed`, `slot_unavailable`, `payments_off`…), when it sent one. */
  readonly code?: string;
  /** Seconds to wait before trying again (429 `Retry-After`). */
  readonly retryAfter?: number;

  constructor({ status, path, body, retryAfter }: { status: number; path: string; body: unknown; retryAfter?: number }) {
    super(`API ${status} ${path}`);
    this.name = 'ApiError';
    this.status = status;
    this.path = path;
    const code = body && typeof body === 'object' ? (body as { code?: unknown }).code : undefined;
    if (typeof code === 'string') this.code = code;
    if (retryAfter !== undefined) this.retryAfter = retryAfter;
    bodies.set(this, body);
  }
}

/** A 2xx answer the app can't read: not JSON, or not the shape the contract (openapi.yaml) gives. */
export class UnexpectedResponseError extends Error {
  readonly path: string;
  constructor(path: string, detail: string) {
    super(`Unexpected response from ${path}: ${detail}`);
    this.name = 'UnexpectedResponseError';
    this.path = path;
  }
}

/**
 * What went wrong, for the message and the reports:
 * - offline: the phone has no connection (NetInfo);
 * - unreachable: the phone is online but no server answered (connection refused or reset, or a 502,
 *   503 or 504 from a proxy in front of it);
 * - timeout: no answer within 15 s;
 * - server: the server failed (500);
 * - unexpected: an answer the app can't read;
 * - refused: the server said no (4xx: its own message);
 * - other: anything else.
 */
export type FailureKind = 'offline' | 'unreachable' | 'timeout' | 'server' | 'unexpected' | 'refused' | 'other';

export function failureKind(error: unknown, online = onlineManager.isOnline()): FailureKind {
  if (error instanceof NetworkError) {
    if (!online) return 'offline';
    return error.kind === 'timeout' ? 'timeout' : 'unreachable';
  }
  if (error instanceof UnexpectedResponseError) return 'unexpected';
  if (error instanceof ApiError) {
    if (error.status === 502 || error.status === 503 || error.status === 504) return 'unreachable';
    if (error.status >= 500) return 'server';
    return 'refused';
  }
  return 'other';
}

/** `Retry-After` as seconds: a number of seconds or an HTTP date. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  const date = Date.parse(trimmed);
  return Number.isNaN(date) ? undefined : Math.max(0, Math.ceil((date - now) / 1000));
}

/** The message for any failure while trying to `action` ("load the categories", "place your order"). */
export function userMessage(error: unknown, context: ErrorContext): string {
  // "Check your internet connection" only when the phone really is offline; online, the server is the problem.
  switch (failureKind(error)) {
    case 'unreachable':
      return (
        context.byStatus?.[error instanceof ApiError ? error.status : 0] ?? `We couldn't reach the shop to ${context.action}. Please try again in a moment.`
      );
    case 'timeout':
      return `The shop took too long to answer while trying to ${context.action}. Please try again in a moment.`;
    case 'unexpected':
      return `We got an answer we didn't expect while trying to ${context.action}. Please try again in a moment.`;
    default:
      break;
  }
  if (error instanceof ApiError) return errorMessage(error.status, bodies.get(error) ?? null, context);
  if (error instanceof NetworkError || error instanceof UserFacingError) return thrownErrorMessage(error, context);
  return 'Something went wrong. Please try again.';
}

/** The server's list of messages (a 422's `errors`), for a refusal with several reasons; empty otherwise. */
export function errorList(error: unknown): string[] {
  if (!(error instanceof ApiError)) return [];
  const body = bodies.get(error);
  const errors = body && typeof body === 'object' ? (body as { errors?: unknown }).errors : undefined;
  return Array.isArray(errors) ? errors.filter((entry): entry is string => typeof entry === 'string') : [];
}

/** The server's own `message`, when it sent one (schedule refusals). */
export function serverMessage(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const body = bodies.get(error);
  const message = body && typeof body === 'object' ? (body as { message?: unknown }).message : undefined;
  return typeof message === 'string' && message.trim() ? message : null;
}

/** Whether trying again could help: no connection, a time-out or a server error. Never a 4xx (429 included). */
export function isRetryable(error: unknown): boolean {
  if (error instanceof NetworkError) return true;
  return error instanceof ApiError && error.status >= 500;
}
