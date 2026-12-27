// What VoiceOver and TalkBack were told during a test (src/a11y/announce.ts).
import { AccessibilityInfo } from 'react-native';

/**
 * Watches the announcements of each test in the file or describe it is called in: the returned
 * function gives what was said so far, in order, one string per announcement.
 */
export function watchAnnouncements(): () => string[] {
  let spy: jest.SpyInstance | null = null;
  beforeEach(() => {
    // React Native's Jest setup already mocks it, and spyOn then hands back that mock with the calls of
    // earlier tests: start each test from none.
    spy = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockImplementation(() => undefined);
    spy.mockClear();
  });
  afterEach(() => {
    spy?.mockRestore();
    spy = null;
  });
  return () => (spy?.mock.calls ?? []).map(([text]) => String(text));
}

/** Lets a batch already on its way be said: it goes two microtasks after its first message. */
export async function settleAnnouncements(): Promise<void> {
  for (let tick = 0; tick < 4; tick += 1) await Promise.resolve();
}
