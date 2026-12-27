// What the design kit's pieces say to VoiceOver and TalkBack (docs/plans/announcements.md): a field's
// error as it appears, a stepper's value after its own press, the form's offline line, AlertText.
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { useState } from 'react';
import { Platform, Text } from 'react-native';

import { AlertText } from '@/components/ui/AlertText';
import { OFFLINE_NOTHING, OfflineFormNote } from '@/components/ui/States';
import { Stepper } from '@/components/ui/Stepper';
import { TextField } from '@/components/ui/TextField';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';

const said = watchAnnouncements();

/** Every host in the tree with an Android live region. */
function liveRegions(): string[] {
  return screen
    .root!.queryAll((node) => typeof node.type === 'string' && node.props.accessibilityLiveRegion != null)
    .map((node) => String(node.props.accessibilityLabel ?? node.type));
}

describe('TextField', () => {
  test('its error is said when it appears and when it changes, and has no live region', async () => {
    const field = (error?: string) => <TextField label="Email *" value="" onChangeText={() => undefined} error={error} />;
    await render(field());
    await screen.rerender(field('Enter your email'));
    await settleAnnouncements();
    await screen.rerender(field('Enter a valid email'));
    await settleAnnouncements();
    await screen.rerender(field('Enter a valid email'));
    await settleAnnouncements();
    expect(said()).toEqual(['Enter your email', 'Enter a valid email']);
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email');
    expect(liveRegions()).toEqual([]);
  });

  test('three fields wrong at once: one announcement', async () => {
    const form = (wrong: boolean) => (
      <>
        <TextField label="Name *" value="" onChangeText={() => undefined} error={wrong ? 'Enter your name' : null} />
        <TextField label="Email *" value="" onChangeText={() => undefined} error={wrong ? 'Enter your email' : null} />
        <TextField label="Password *" value="" onChangeText={() => undefined} error={wrong ? 'Enter a password' : null} />
      </>
    );
    await render(form(false));
    await screen.rerender(form(true));
    await settleAnnouncements();
    expect(said()).toEqual(['Enter your name. Enter your email. Enter a password']);
  });
});

function Quantity({ input = false, unit = 'pieces', start = 2 }: { input?: boolean; unit?: string; start?: number }) {
  const [value, setValue] = useState(start);
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <>
      <Stepper
        value={value}
        min={1}
        max={5}
        unit={unit}
        onChange={setValue}
        input={
          input
            ? {
                label: 'Quantity of Pencil',
                text: draft ?? String(value),
                onChangeText: setDraft,
                onCommit: () => (setValue(Number(draft) || 1), setDraft(null)),
              }
            : undefined
        }
      />
      <Text onPress={() => setValue(1)} accessibilityRole="button" style={{ minHeight: 48 }}>
        Reset
      </Text>
    </>
  );
}

describe('Stepper', () => {
  test.each([
    ['ios', false],
    ['android', false],
    ['ios', true],
    ['android', true],
  ] as const)('on %s (a text box: %s): − and + say the new value; nothing has a live region', async (os, input) => {
    jest.replaceProperty(Platform, 'OS', os);
    await render(<Quantity input={input} />);
    await userEvent.press(screen.getByRole('button', { name: 'One more' }));
    await settleAnnouncements();
    await userEvent.press(screen.getByRole('button', { name: 'One less' }));
    await settleAnnouncements();
    expect(said()).toEqual(['Quantity 3 pieces', 'Quantity 2 pieces']);
    expect(liveRegions()).toEqual([]);
  });

  test('a typed quantity is left to the caller that applies it: the stepper says nothing of it', async () => {
    await render(<Quantity input />);
    const box = screen.getByLabelText('Quantity of Pencil');
    await fireEvent.changeText(box, '4');
    await fireEvent(box, 'endEditing');
    await settleAnnouncements();
    expect(screen.getByLabelText('Quantity of Pencil').props.value).toBe('4');
    expect(said()).toEqual([]);
  });

  test('a value changed by something else (a reset after Add to cart) is not said', async () => {
    await render(<Quantity start={3} />);
    await userEvent.press(screen.getByRole('button', { name: 'Reset' }));
    await settleAnnouncements();
    expect(screen.getByLabelText('Quantity 1 pieces')).toBeOnTheScreen();
    expect(said()).toEqual([]);
  });
});

describe('OfflineFormNote', () => {
  afterEach(async () => {
    await act(async () => onlineManager.setOnline(true));
  });

  test('going offline on a form says the line, which has no live region', async () => {
    await render(<OfflineFormNote />);
    await act(async () => onlineManager.setOnline(false));
    await settleAnnouncements();
    expect(screen.getByText(OFFLINE_NOTHING)).toBeOnTheScreen();
    expect(said()).toEqual([OFFLINE_NOTHING]);
    expect(liveRegions()).toEqual([]);
  });
});

describe('AlertText', () => {
  test('nothing drawn without text; said as it appears or changes; held, back the same, not again', async () => {
    const line = (text: string | null, hold = false) => <AlertText hold={hold}>{text}</AlertText>;
    await render(line(null));
    expect(screen.queryByRole('alert')).toBeNull();
    await screen.rerender(line('Enter a price'));
    await settleAnnouncements();
    await screen.rerender(line(null, true));
    await screen.rerender(line('Enter a price'));
    await settleAnnouncements();
    await screen.rerender(line('The lowest price is more than the highest'));
    await settleAnnouncements();
    expect(said()).toEqual(['Enter a price', 'The lowest price is more than the highest']);
    expect(screen.getByRole('alert')).toHaveTextContent('The lowest price is more than the highest');
  });
});
