// When a component's message is said: after its screen's first render, on the screen in view, once
// per new message or key; a value after its control's own press; a counter's change on iOS.
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { NavigationContext } from 'expo-router/react-navigation';
import { useState } from 'react';
import { Platform, Pressable, Text } from 'react-native';

import { markScreenReady, __resetAnnouncementsForTests } from '@/a11y/announce';
import { ScreenScope } from '@/a11y/ScreenScope';
import { useAnnouncement, useChangeAnnouncement, usePressedChange } from '@/a11y/useAnnouncement';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';

const said = watchAnnouncements();

let focused = true;
const navigation = { isFocused: () => focused } as never;
afterEach(() => {
  focused = true;
});

function Message({ text, announceKey, hold }: { text?: string | null; announceKey?: unknown; hold?: boolean }) {
  useAnnouncement(text, { key: announceKey, hold });
  return text ? <Text>{text}</Text> : null;
}

/** A screen in a navigator, with its scope, holding one message. */
const onScreen = (props: Parameters<typeof Message>[0]) => (
  <NavigationContext.Provider value={navigation}>
    <ScreenScope>
      <Message {...props} />
    </ScreenScope>
  </NavigationContext.Provider>
);

async function show(props: Parameters<typeof Message>[0]) {
  await screen.rerender(onScreen(props));
  await settleAnnouncements();
}

describe('useAnnouncement', () => {
  test('what is there at the screen’s first render is not said; what appears later is', async () => {
    await render(onScreen({ text: 'Couldn’t load products.' }));
    await settleAnnouncements();
    expect(said()).toEqual([]);
    await show({ text: null });
    await show({ text: 'Couldn’t load categories.' });
    expect(said()).toEqual(['Couldn’t load categories.']);
  });

  test('a change is said; the same text again is not', async () => {
    await render(onScreen({ text: null }));
    await show({ text: 'Enter your email' });
    await show({ text: 'Enter a valid email' });
    await show({ text: 'Enter a valid email' });
    expect(said()).toEqual(['Enter your email', 'Enter a valid email']);
  });

  test('a new key says the same text again (a refusal on each press)', async () => {
    const first = {};
    await render(onScreen({ text: null }));
    await show({ text: 'Only 3 are available.', announceKey: first });
    await show({ text: 'Only 3 are available.', announceKey: first });
    await show({ text: 'Only 3 are available.', announceKey: {} });
    expect(said()).toEqual(['Only 3 are available.', 'Only 3 are available.']);
  });

  test('a message that goes and comes back is said again', async () => {
    await render(onScreen({ text: null }));
    await show({ text: 'Couldn’t check your cart.' });
    await show({ text: null });
    await show({ text: 'Couldn’t check your cart.' });
    expect(said()).toEqual(['Couldn’t check your cart.', 'Couldn’t check your cart.']);
  });

  test('held while it goes: back the same, it is not said again; back changed, it is', async () => {
    await render(onScreen({ text: null }));
    await show({ text: 'Only 2 left.' });
    await show({ text: null, hold: true });
    await show({ text: 'Only 2 left.' });
    await show({ text: null, hold: true });
    await show({ text: 'Only 1 left.' });
    expect(said()).toEqual(['Only 2 left.', 'Only 1 left.']);
  });

  test('held, then gone for good: the next one is said even with the same text', async () => {
    await render(onScreen({ text: null }));
    await show({ text: 'Only 2 left.' });
    await show({ text: null, hold: true });
    await show({ text: null });
    await show({ text: 'Only 2 left.' });
    expect(said()).toEqual(['Only 2 left.', 'Only 2 left.']);
  });

  test('on a hidden screen: not said, nor when the screen is back in view; a change then is', async () => {
    await render(onScreen({ text: null }));
    focused = false;
    await show({ text: 'Couldn’t load your account.' });
    focused = true;
    await show({ text: 'Couldn’t load your account.' });
    expect(said()).toEqual([]);
    await show({ text: 'You’re offline. Connect to the internet and try again.' });
    expect(said()).toEqual(['You’re offline. Connect to the internet and try again.']);
  });

  test('outside a screen (a bottom sheet on the phone): said when it appears', async () => {
    await render(<Message text="Enter a price" />);
    await settleAnnouncements();
    expect(said()).toEqual(['Enter a price']);
  });

  test('outside a navigator, a screen is in view', async () => {
    await render(
      <ScreenScope>
        <Message text={null} />
      </ScreenScope>,
    );
    await screen.rerender(
      <ScreenScope>
        <Message text="Enter your name" />
      </ScreenScope>,
    );
    await settleAnnouncements();
    expect(said()).toEqual(['Enter your name']);
  });

  test('under the native splash: a message gone by the time it goes is not said', async () => {
    __resetAnnouncementsForTests({ splashGone: false });
    await render(onScreen({ text: null }));
    await show({ text: 'Link copied' });
    await show({ text: 'Consignment number copied' });
    await act(async () => markScreenReady());
    await settleAnnouncements();
    expect(said()).toEqual(['Consignment number copied']);
  });
});

function Counter({ start = 1, reset }: { start?: number; reset?: number }) {
  const [value, setValue] = useState(start);
  const [, setNothing] = useState(0);
  const [shownReset, setShownReset] = useState(reset);
  if (reset !== shownReset) {
    setShownReset(reset);
    setValue(start);
  }
  const label = `Quantity ${value}`;
  const arm = usePressedChange(label);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="One more"
        style={{ height: 48, width: 48 }}
        onPress={() => {
          arm();
          setValue(value + 1);
        }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Refused"
        style={{ height: 48, width: 48 }}
        onPress={() => {
          arm();
          setNothing((count) => count + 1);
        }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Does nothing"
        style={{ height: 48, width: 48 }}
        onPress={() => {
          arm();
        }}
      />
      <Text>{label}</Text>
    </>
  );
}

describe('usePressedChange', () => {
  test.each(['ios', 'android'] as const)('on %s, a press that changes the value says it', async (os) => {
    jest.replaceProperty(Platform, 'OS', os);
    await render(<Counter />);
    await userEvent.press(screen.getByRole('button', { name: 'One more' }));
    await settleAnnouncements();
    expect(said()).toEqual(['Quantity 2']);
  });

  test('a change without a press (a reset after Add to cart) is not said', async () => {
    await render(<Counter start={1} reset={0} />);
    await userEvent.press(screen.getByRole('button', { name: 'One more' }));
    await screen.rerender(<Counter start={1} reset={1} />);
    await settleAnnouncements();
    expect(screen.getByText('Quantity 1')).toBeOnTheScreen();
    expect(said()).toEqual(['Quantity 2']);
  });

  test('a press that renders without a change leaves nothing armed for the next change', async () => {
    await render(<Counter start={1} reset={0} />);
    await userEvent.press(screen.getByRole('button', { name: 'Refused' }));
    await screen.rerender(<Counter start={5} reset={1} />);
    await settleAnnouncements();
    expect(screen.getByText('Quantity 5')).toBeOnTheScreen();
    expect(said()).toEqual([]);
  });

  test('a press that doesn’t render counts for nothing a second later', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-01T09:00:00Z') });
    try {
      await render(<Counter start={1} reset={0} />);
      await userEvent.press(screen.getByRole('button', { name: 'Does nothing' }));
      jest.setSystemTime(new Date('2026-12-01T09:00:01.500Z'));
      await screen.rerender(<Counter start={5} reset={1} />);
      await settleAnnouncements();
      expect(screen.getByText('Quantity 5')).toBeOnTheScreen();
      expect(said()).toEqual([]);
    } finally {
      jest.clearAllTimers();
      jest.useRealTimers();
    }
  });
});

function Pictures({ text }: { text: string | null }) {
  useChangeAnnouncement(text);
  return text ? <Text>{text}</Text> : null;
}

describe('useChangeAnnouncement', () => {
  test('on iOS: its first value is not said, a change is', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await render(<Pictures text="Image 1 / 5" />);
    await screen.rerender(<Pictures text="Image 2 / 5" />);
    await settleAnnouncements();
    expect(said()).toEqual(['Image 2 / 5']);
  });

  test('on Android nothing: the element keeps its live region', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await render(<Pictures text="Image 1 / 5" />);
    await screen.rerender(<Pictures text="Image 2 / 5" />);
    await settleAnnouncements();
    expect(said()).toEqual([]);
  });

  test('showing again is not a change: drawn anew, or gone and back in the same element', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    await render(<Pictures text="Image 1 / 5" />);
    await screen.unmount();
    await render(<Pictures text="Image 3 / 5" />);
    await screen.rerender(<Pictures text={null} />);
    await screen.rerender(<Pictures text="Image 4 / 5" />);
    await settleAnnouncements();
    expect(said()).toEqual([]);
  });

  test('a change on a hidden screen is not said', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const tree = (text: string) => (
      <NavigationContext.Provider value={navigation}>
        <ScreenScope>
          <Pictures text={text} />
        </ScreenScope>
      </NavigationContext.Provider>
    );
    await render(tree('Image 1 / 5'));
    focused = false;
    await act(async () => screen.rerender(tree('Image 2 / 5')));
    await settleAnnouncements();
    expect(said()).toEqual([]);
  });
});
