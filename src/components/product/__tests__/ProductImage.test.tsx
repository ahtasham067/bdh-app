// A picture that fails to load (TEST_PLAN "Pictures: missing files and old-site"; SCREENS_AND_FLOWS
// "Product pictures"): the kind's drawing stays in its place, with no error text, no broken image, no
// retry loop and no Sentry event. Every picture well in the app is a ProductImage: the cards, the
// gallery, a cart line, an order's lines and the wishlist's rows.
import * as Sentry from '@sentry/react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { ProductImage } from '@/components/product/ProductImage';

const COVER = 'https://res.cloudinary.com/demo/image/upload/v1/bdh/notebook.jpg';
const OTHER = 'https://res.cloudinary.com/demo/image/upload/v1/bdh/notebook-2.jpg';

/** What expo-image sends when a file can't be had (a 404, a deleted Cloudinary asset). */
const fail = () => fireEvent(screen.getByTestId('pic-photo'), 'error', { nativeEvent: { error: 'HTTP 404' } });

type Host = ReturnType<typeof screen.getByTestId>;
/** A drawing's paths: the kind's drawing is what a well shows without its photo. */
const shapesOf = (node: Host | string): string[] =>
  typeof node === 'string' ? [] : [...(typeof node.props.d === 'string' ? [node.props.d as string] : []), ...node.children.flatMap(shapesOf)];
const drawing = () => shapesOf(screen.getByTestId('pic'));

const picture = (props: Partial<Parameters<typeof ProductImage>[0]> = {}) => (
  <ProductImage name="Red Notebook" category="Stationery" image={COVER} points={160} testID="pic" {...props} />
);

beforeEach(() => {
  jest.mocked(Sentry.captureException).mockClear();
  jest.mocked(Sentry.captureMessage).mockClear();
});

test('a photo that fails: the drawing stays, no text, onFailed once, and no Sentry event', async () => {
  const onFailed = jest.fn();
  await render(picture({ onFailed }));
  expect(screen.getByTestId('pic-photo')).toBeOnTheScreen();
  await fail();
  expect(screen.queryByTestId('pic-photo')).toBeNull();
  // The kind's drawing (the placeholder) is what is left: no error text, no broken-image icon.
  const well = within(screen.getByTestId('pic'));
  expect(well.queryAllByText(/./)).toHaveLength(0);
  expect(drawing().length).toBeGreaterThan(0);
  expect(onFailed).toHaveBeenCalledTimes(1);
  // ProductImage reports nothing today: this keeps a report out of its onError.
  expect(Sentry.captureException).not.toHaveBeenCalled();
  expect(Sentry.captureMessage).not.toHaveBeenCalled();
});

test('the same file is not asked for again while it shows (no retry loop); a new one is tried', async () => {
  const shown = await render(picture());
  await fail();
  await shown.rerender(picture({ index: 3 }));
  expect(screen.queryByTestId('pic-photo')).toBeNull();
  await shown.rerender(picture({ image: OTHER }));
  expect(screen.getByTestId('pic-photo').props.source).toEqual([expect.objectContaining({ uri: expect.stringContaining('notebook-2.jpg') })]);
});

test('a dimmed well (the wishlist’s "No longer available") keeps its dimmed drawing when the photo fails', async () => {
  await render(picture({ dimmed: true }));
  await fail();
  expect(screen.queryByTestId('pic-photo')).toBeNull();
  expect(drawing().length).toBeGreaterThan(0);
  // The drawing sits in the well's first child, dimmed to half.
  expect(screen.getByTestId('pic').children[0]).toHaveStyle({ opacity: 0.5 });
});
