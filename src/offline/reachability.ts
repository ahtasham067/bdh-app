// Whether the shop answers, and the connection notice under every header (NON_FUNCTIONAL "Network
// state"). The phone can be online while the shop doesn't answer: its host is down or unknown, a proxy
// in front of it answers 502, 503 or 504, or nothing comes back within 15 s.
// - The query cache marks it (src/offline/queryClient.ts): a load that fails that way, after its
//   retries and while the phone is online, sets the flag; the next answer from the network clears it,
//   and so does going offline. A cancelled load, a refusal (4xx), a server fault (500) or an answer the
//   app can't read leave it alone. Restoring the saved cache and writing to it (setQueryData) don't call
//   the cache's callbacks, so they change nothing.
// - The last answer wins: when one endpoint fails while others answer, the notice can come and go.
// - Log in, checkout and the forms don't go through the query cache: their own messages say "We
//   couldn't reach the shop to …".
// The notice is offline first, then unreachable. watchConnectionNotices() announces each new one once,
// however many screens show the banner (every tab keeps its own).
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

/** A load failed after its retries: no answer while the phone is online marks the shop unreachable. */
export function noteLoadFailure(error: unknown): void {
  if (!onlineManager.isOnline()) return;
  const kind = failureKind(error, true);
  if (kind === 'unreachable' || kind === 'timeout') setUnreachable(true);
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

let stopWatching: (() => void) | null = null;

/**
 * Started once at launch (app/_layout.tsx): going offline clears the flag (the offline notice says
 * more), and each new notice is announced once to VoiceOver and TalkBack.
 */
export function watchConnectionNotices(): () => void {
  if (stopWatching) return stopWatching;
  const offClear = onlineManager.subscribe((online) => {
    if (!online) setUnreachable(false);
  });
  let last: ConnectionNotice | null = null;
  const update = () => {
    const now = connectionNotice();
    if (now === last) return;
    last = now;
    if (now) AccessibilityInfo.announceForAccessibility(NOTICE_MESSAGES[now]);
  };
  const offNotice = subscribeNotice(update);
  update();
  stopWatching = () => {
    offClear();
    offNotice();
    stopWatching = null;
  };
  return stopWatching;
}

export function __resetReachabilityForTests(): void {
  stopWatching?.();
  setUnreachable(false);
}
