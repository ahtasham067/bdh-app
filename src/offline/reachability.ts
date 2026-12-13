// Whether the shop answers, and the connection notice under every header (NON_FUNCTIONAL "Network
// state"). The phone can be online while the shop doesn't answer: its host is down or unknown, a proxy
// in front of it answers 502, 503 or 504, or nothing comes back within 15 s.
// - The query cache marks it (src/offline/queryClient.ts): a load that fails that way, after its
//   retries and while the phone is online, sets the flag. Any answer from the shop clears it: a success,
//   and also a refusal (4xx), a server fault (500) or an answer the app can't read, since the shop did
//   answer. Going offline clears it too. A cancelled load, or a build with no API address, changes
//   nothing; restoring the saved cache and writing to it (setQueryData) don't call the cache's
//   callbacks, so they change nothing either.
// - The last answer wins: when one endpoint fails while others answer, the notice can come and go.
// - Back in the app, stale and failed queries load again (src/offline/network.ts, focusManager), so
//   the notice goes once the shop answers; a screen's Try again does the same.
// - Log in, checkout and the forms don't go through the query cache: their own messages say "We
//   couldn't reach the shop to …".
// The notice is offline first, then unreachable. The first banner that shows a notice announces it,
// once however many screens show it (every tab keeps its own banner), and only once the native splash
// has gone (markScreenReady, app/_layout.tsx): an announcement under the splash would be lost. It is
// said again after the notice has gone.
import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

import { failureKind } from '@/api/errors';

export const OFFLINE_MESSAGE = 'You are offline, showing saved items';
/** No claim about saved items: a screen may have none (it shows its own message then). */
export const UNREACHABLE_MESSAGE = "We can't reach the shop right now";

export type ConnectionNotice = 'offline' | 'unreachable';

export const NOTICE_MESSAGES: Record<ConnectionNotice, string> = { offline: OFFLINE_MESSAGE, unreachable: UNREACHABLE_MESSAGE };

let unreachable = false;
const listeners = new Set<() => void>();

function setUnreachable(value: boolean): void {
  if (unreachable === value) return;
  unreachable = value;
  for (const listener of [...listeners]) listener();
}

/** A load failed after its retries: no answer while online marks the shop unreachable; an answer clears it. */
export function noteLoadFailure(error: unknown): void {
  if (!onlineManager.isOnline()) return;
  const kind = failureKind(error, true);
  if (kind === 'unreachable' || kind === 'timeout') setUnreachable(true);
  else if (kind === 'refused' || kind === 'server' || kind === 'unexpected') setUnreachable(false);
}

/** A load got its answer from the network. */
export function noteLoadSuccess(): void {
  setUnreachable(false);
}

export function shopUnreachable(): boolean {
  return unreachable;
}

export function subscribeReachability(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** What the banner says now: offline, unreachable, or nothing (null). */
export function connectionNotice(): ConnectionNotice | null {
  if (!onlineManager.isOnline()) return 'offline';
  return unreachable ? 'unreachable' : null;
}

function subscribeNotice(listener: () => void): () => void {
  const offOnline = onlineManager.subscribe(listener);
  const offReach = subscribeReachability(listener);
  return () => {
    offOnline();
    offReach();
  };
}

export function useConnectionNotice(): ConnectionNotice | null {
  return useSyncExternalStore(subscribeNotice, connectionNotice, connectionNotice);
}

/** The notice last announced, until it goes: one announcement for all the banners showing it. */
let announced: ConnectionNotice | null = null;
/** False while the native splash is up; a notice shown meanwhile waits for it to go. */
let screenReady = false;
let waiting: ConnectionNotice | null = null;

/** Called by every banner showing a notice: the first one says it to VoiceOver and TalkBack. */
export function announceNotice(notice: ConnectionNotice): void {
  if (announced === notice) return;
  if (!screenReady) {
    waiting = notice;
    return;
  }
  announced = notice;
  AccessibilityInfo.announceForAccessibility(NOTICE_MESSAGES[notice]);
}

/** The native splash has gone: a notice still showing is said now. */
export function markScreenReady(): void {
  if (screenReady) return;
  screenReady = true;
  const notice = waiting;
  waiting = null;
  if (notice && connectionNotice() === notice) announceNotice(notice);
}

/** No notice any more: the next one is announced again. */
export function forgetAnnouncement(): void {
  announced = null;
  waiting = null;
}

let stopWatching: (() => void) | null = null;

/**
 * Started once at launch (app/_layout.tsx): going offline clears the flag (the offline notice says
 * more), and when no notice is left, the next one will be announced again, even if no banner was
 * mounted to see the notice go.
 */
export function watchConnectionNotices(): () => void {
  if (stopWatching) return stopWatching;
  const offClear = onlineManager.subscribe((online) => {
    if (!online) setUnreachable(false);
  });
  const offNotice = subscribeNotice(() => {
    if (connectionNotice() === null) forgetAnnouncement();
  });
  stopWatching = () => {
    offClear();
    offNotice();
    stopWatching = null;
  };
  return stopWatching;
}

/** Back to launch: no flag, nothing announced, the splash up unless `splashGone`. */
export function __resetReachabilityForTests({ splashGone = true }: { splashGone?: boolean } = {}): void {
  stopWatching?.();
  setUnreachable(false);
  forgetAnnouncement();
  screenReady = splashGone;
}
