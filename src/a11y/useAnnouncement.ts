// The three ways a component announces (docs/plans/announcements.md, "The rules").
import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { announce } from '@/a11y/announce';
import { useScreenState } from '@/a11y/ScreenScope';

const NOTHING = Symbol('nothing showing');

/**
 * Says `message` when it appears or changes, while its screen is in view and past its first render.
 * What shows at the first render, or appears while the screen is hidden, is marked seen and never said.
 * - `key`: said again when it changes, with the same text (a refusal on each press).
 * - `hold`: while true, the message going doesn't count: one that comes back the same isn't said
 *   again (the cart's messages, which vanish while the quote is refetched).
 * When the message goes (not held), the next one is said, even with the same text.
 */
export function useAnnouncement(message: string | null | undefined, { key, hold = false }: { key?: unknown; hold?: boolean } = {}): void {
  const screen = useScreenState();
  const seen = useRef<{ key: unknown; text: string } | null>(null);
  const showing = useRef<unknown>(NOTHING);

  useEffect(() => {
    if (!message) {
      showing.current = NOTHING;
      if (!hold) seen.current = null;
      return;
    }
    const shown = { key, text: message };
    showing.current = shown.key === undefined ? message : key;
    const now = showing.current;
    if (seen.current && Object.is(seen.current.key, key) && seen.current.text === message) return;
    seen.current = shown;
    if (!screen.settled() || !screen.inView()) return;
    announce(message, () => Object.is(showing.current, now));
  }, [message, key, hold, screen]);

  useEffect(
    () => () => {
      showing.current = NOTHING;
    },
    [],
  );
}

/** How long after its press a control's change still counts as that press's (it renders within ms). */
const PRESS_WINDOW_MS = 1000;

/**
 * A value the user changes with this control (a stepper, the card's count): call the returned `arm`
 * in the control's press handler. The next render says `text` if it changed, on both platforms. Any
 * render disarms it, and an arm older than a second counts for nothing, so a value that changes for
 * another reason (a reset after Add to cart, the first value) isn't said. No timer is left running.
 */
export function usePressedChange(text: string | null | undefined): () => void {
  const armedAt = useRef<number | null>(null);
  const last = useRef(text);

  useEffect(() => {
    const changed = text !== last.current;
    last.current = text;
    if (armedAt.current === null) return;
    const fresh = Date.now() - armedAt.current < PRESS_WINDOW_MS;
    armedAt.current = null;
    if (fresh && changed && text) announce(text);
  });

  return useCallback(() => {
    armedAt.current = Date.now();
  }, []);
}

/**
 * iOS only, for an element that keeps its Android live region (the gallery's counters): says a change
 * of `text` while the element stays shown and its screen is in view. Its first value isn't a change.
 */
export function useChangeAnnouncement(text: string | null | undefined): void {
  const screen = useScreenState();
  const last = useRef(text);

  useEffect(() => {
    const before = last.current;
    last.current = text;
    if (Platform.OS !== 'ios' || !text || !before || before === text || !screen.inView()) return;
    announce(text);
  }, [text, screen]);
}
