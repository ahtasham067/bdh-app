import { render, screen, userEvent } from '@testing-library/react-native';
import { Text } from 'react-native';

import { Button } from '../Button';
import { ActiveFilterChip, Chip } from '../Chip';
import { EmptyState, savedAgo } from '../States';
import { Stepper } from '../Stepper';

jest.useFakeTimers();

test('a disabled button says so and ignores presses', async () => {
  const onPress = jest.fn();
  await render(<Button label="Add to cart" onPress={onPress} disabled />);
  const button = screen.getByRole('button', { name: 'Add to cart' });
  expect(button).toBeDisabled();
  await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(button);
  expect(onPress).not.toHaveBeenCalled();
});

test('a chosen chip is selected; an active filter reads "Remove filter …"', async () => {
  const onRemove = jest.fn();
  await render(
    <>
      <Chip label="Pens" selected onPress={() => {}} />
      <ActiveFilterChip name="Category" value="Pens" onRemove={onRemove} />
    </>,
  );
  expect(screen.getByRole('button', { name: 'Pens', selected: true })).toBeOnTheScreen();
  await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(screen.getByRole('button', { name: 'Remove filter Category: Pens' }));
  expect(onRemove).toHaveBeenCalled();
});

test('the stepper stays within its limits', async () => {
  const onChange = jest.fn();
  await render(<Stepper value={12} min={12} max={20} onChange={onChange} unit="pieces" />);
  expect(screen.getByRole('button', { name: 'One less' })).toBeDisabled();
  await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(screen.getByRole('button', { name: 'One more' }));
  expect(onChange).toHaveBeenCalledWith(13);
});

test('an empty state shows its title, text and actions', async () => {
  await render(
    <EmptyState icon={<Text>i</Text>} title="Your wishlist is empty" text="Tap the heart on any product to save it for later.">
      <Button label="Back to shopping" />
    </EmptyState>,
  );
  expect(screen.getByRole('header', { name: 'Your wishlist is empty' })).toBeOnTheScreen();
  expect(screen.getByText('Tap the heart on any product to save it for later.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Back to shopping' })).toBeOnTheScreen();
});

test('how old a saved copy is', () => {
  const now = 1_000_000_000_000;
  expect(savedAgo(now - 20_000, now)).toBe('just now');
  expect(savedAgo(now - 5 * 60_000, now)).toBe('5 min ago');
  expect(savedAgo(now - 2 * 3_600_000, now)).toBe('2 h ago');
  expect(savedAgo(now - 26 * 3_600_000, now)).toBe('1 day ago');
});
