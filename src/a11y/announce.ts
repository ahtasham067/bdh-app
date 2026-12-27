// What VoiceOver and TalkBack are told (NON_FUNCTIONAL "Screen readers": cart changes and form errors
// are announced, the offline banner once; docs/plans/announcements.md has the rules).
// - One call for both platforms, announceForAccessibilityWithOptions with `queue`: on iOS an
//   announcement waits for the speech already under way; Android takes no options and TalkBack decides.
//   Android 16 deprecates announcements (services "may choose to ignore" them); the alternatives can't
//   speak an element that appears, so the release's TalkBack pass checks they are still spoken.
// - The messages of one press and of the render it causes are joined into one announcement, each once.
//   The batch is said two microtasks after its first message: React (Fabric) renders a press in a
//   microtask queued by its first state change, so a handler's message joins that render's messages
//   whether it was given before or after the state change. Promises, not queueMicrotask, which Jest's
//   fake timers hold back.
// - Until the native splash has gone (markScreenReady, app/_layout.tsx), messages wait: one said under
//   the splash would be lost. Then those still showing are said.
import { AccessibilityInfo } from 'react-native';

interface Message {
  text: string;
  stillShowing: () => boolean;
}

let batch: Message[] = [];
let waiting: Message[] = [];
let screenReady = false;
/** Changed by the test reset, so a batch already on its way from an earlier test is not said. */
let generation = 0;

const CLOSED = /[.!?…:;]["”’)]?$/;

/** A sentence without its closing stop, for comparing: "Email has already been taken." is "email has already been taken". */
const bare = (sentence: string) =>
  sentence
    .trim()
    .replace(/[.!?…:;]+["”’)]?$/, '')
    .toLowerCase();
const sentencesOf = (message: string) =>
  message
    .replace(/([.!?…])\s+/g, '$1\n')
    .split('\n')
    .map(bare);

/**
 * The messages as one announcement: each once, in order, each but the last closed with a full stop.
 * The same words with or without a closing stop are one message, said as first given. A message that
 * is already a whole sentence of another one is left out (a form's notice that lists the errors also
 * shown under their fields).
 */
export function joinSpoken(messages: readonly string[]): string {
  const unique: string[] = [];
  for (const message of messages.map((entry) => entry.trim()).filter(Boolean)) {
    if (!unique.some((kept) => bare(kept) === bare(message))) unique.push(message);
  }
  const kept = unique.filter(
    (message) => !unique.some((other) => other !== message && sentencesOf(other).length > 1 && sentencesOf(other).includes(bare(message))),
  );
  return kept.map((message, at) => (at < kept.length - 1 && !CLOSED.test(message) ? `${message}.` : message)).join(' ');
}

function say(messages: readonly Message[]): void {
  const text = joinSpoken(messages.filter((message) => message.stillShowing()).map((message) => message.text));
  if (text) AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
}

function flush(at: number): void {
  if (at !== generation) return;
  const messages = batch;
  batch = [];
  say(messages);
}

/**
 * Says `text` to VoiceOver and TalkBack, with the other messages of the same press or render.
 * `stillShowing` is asked when it is said: a message gone by then (or by the end of the splash) isn't.
 */
export function announce(text: string, stillShowing: () => boolean = () => true): void {
  if (!text.trim()) return;
  const message = { text, stillShowing };
  if (!screenReady) {
    waiting.push(message);
    return;
  }
  batch.push(message);
  if (batch.length > 1) return;
  const at = generation;
  void Promise.resolve().then(() => {
    void Promise.resolve().then(() => flush(at));
  });
}

/** The native splash has gone: the messages given meanwhile and still showing are said now. */
export function markScreenReady(): void {
  if (screenReady) return;
  screenReady = true;
  const messages = waiting;
  waiting = [];
  say(messages);
}

/** Nothing waiting or on its way; the splash gone unless `splashGone` is false (jest.setup.ts). */
export function __resetAnnouncementsForTests({ splashGone = true }: { splashGone?: boolean } = {}): void {
  generation += 1;
  batch = [];
  waiting = [];
  screenReady = splashGone;
}
