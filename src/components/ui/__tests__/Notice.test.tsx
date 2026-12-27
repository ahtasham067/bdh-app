// The notice: one element when it holds only text, never when it holds controls; what it says to
// VoiceOver and TalkBack by default, and when asked.
import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Notice, type NoticeProps } from '@/components/ui/Notice';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';

const said = watchAnnouncements();

async function appear(props: Omit<NoticeProps, 'style'>) {
  await render(<Text>Screen</Text>);
  await screen.rerender(<Notice {...props} />);
  await settleAnnouncements();
}

test('an error with text only: one alert, labelled by the platform from what it shows, said when it appears', async () => {
  await render(
    <Notice tone="error" title="Couldn’t log in">
      Check your password.
    </Notice>,
  );
  const alert = screen.getByRole('alert');
  expect(alert.props.accessible).toBe(true);
  expect(alert.props.accessibilityLabel).toBeUndefined();
  expect(screen.getByRole('alert', { name: 'Couldn’t log in Check your password.' })).toBe(alert);
  await settleAnnouncements();
  expect(said()).toEqual(['Couldn’t log in. Check your password.']);
});

test('a notice with a button inside is not one element, has no role, and the button stays reachable', async () => {
  await render(
    <Notice tone="error">
      <Text>Couldn’t load the options.</Text>
      <Button label="Try again" tone="text" onPress={() => undefined} />
    </Notice>,
  );
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeOnTheScreen();
  await settleAnnouncements();
  expect(said()).toEqual([]);
});

test.each([['success'], ['info'], ['warning']] as const)('a %s notice with text only is one element but says nothing by default', async (tone) => {
  await appear({ tone, children: 'Message sent.' });
  expect(screen.getByText('Message sent.')).toBeOnTheScreen();
  expect(said()).toEqual([]);
});

test('announce: its own text when true, the given text when a string, nothing when false', async () => {
  await appear({ tone: 'success', title: 'Thank you', children: 'We’ll reply soon.', announce: true });
  expect(said()).toEqual(['Thank you. We’ll reply soon.']);
  await screen.rerender(<Text>Gone</Text>);
  await screen.rerender(
    <Notice tone="error" announce="Couldn’t load your wishlist.">
      <Text>Couldn’t load your wishlist.</Text>
    </Notice>,
  );
  // Said before it goes: a notice gone before its batch is said isn't said.
  await settleAnnouncements();
  await screen.rerender(<Text>Gone</Text>);
  await screen.rerender(
    <Notice tone="error" announce={false}>
      Only 3 are available.
    </Notice>,
  );
  await settleAnnouncements();
  expect(said()).toEqual(['Thank you. We’ll reply soon.', 'Couldn’t load your wishlist.']);
});

test('announceKey says it again with the same text', async () => {
  await appear({ tone: 'error', children: 'Only 3 are available.', announceKey: 1 });
  await screen.rerender(
    <Notice tone="error" announceKey={2}>
      Only 3 are available.
    </Notice>,
  );
  await settleAnnouncements();
  expect(said()).toEqual(['Only 3 are available.', 'Only 3 are available.']);
});

test('announceHold: gone and back the same, it is not said again', async () => {
  await appear({ tone: 'info', title: 'Some prices have changed', children: 'Pen now Rs 50.', announce: true });
  await screen.rerender(<Notice tone="info" announce announceHold />);
  await screen.rerender(
    <Notice tone="info" title="Some prices have changed" announce>
      Pen now Rs 50.
    </Notice>,
  );
  await settleAnnouncements();
  expect(said()).toEqual(['Some prices have changed. Pen now Rs 50.']);
});
