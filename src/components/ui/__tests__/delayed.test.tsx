import { act, renderHook } from '@testing-library/react-native';

import { useDelayedFlag } from '@/components/ui/delayed';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('true only once it has been on for the delay; false at once when off; each new on waits again', async () => {
  // Every value the hook gives, so "at once" means the very render in which it goes off.
  const given: boolean[] = [];
  const { result, rerender } = await renderHook(
    ({ on }: { on: boolean }) => {
      const flag = useDelayedFlag(on, 300);
      given.push(flag);
      return flag;
    },
    { initialProps: { on: true } },
  );
  await act(async () => jest.advanceTimersByTime(299));
  expect(result.current).toBe(false);
  await act(async () => jest.advanceTimersByTime(1));
  expect(result.current).toBe(true);
  given.length = 0;
  await rerender({ on: false });
  expect(given[0]).toBe(false);
  expect(given).not.toContain(true);
  await rerender({ on: true });
  expect(result.current).toBe(false);
  await act(async () => jest.advanceTimersByTime(299));
  expect(result.current).toBe(false);
  await act(async () => jest.advanceTimersByTime(1));
  expect(result.current).toBe(true);
});

test('off before the delay: never shown; unmounting clears the timer', async () => {
  const { result, rerender, unmount } = await renderHook(({ on }: { on: boolean }) => useDelayedFlag(on, 300), { initialProps: { on: true } });
  await act(async () => jest.advanceTimersByTime(200));
  await rerender({ on: false });
  await act(async () => jest.advanceTimersByTime(500));
  expect(result.current).toBe(false);
  const set = jest.spyOn(global, 'setTimeout');
  const clear = jest.spyOn(global, 'clearTimeout');
  await rerender({ on: true });
  const index = set.mock.calls.findIndex(([, ms]) => ms === 300);
  const timer = set.mock.results[index].value as unknown;
  expect(clear).not.toHaveBeenCalledWith(timer);
  await unmount();
  expect(clear).toHaveBeenCalledWith(timer);
});
