import { act, render, screen, userEvent } from '@testing-library/react-native';

import { readCart } from '@/cart/cart';
import { OptionsContext } from '@/components/product/optionsContext';
import { appStore } from '@/storage/kv';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';

import { ProductCard } from '../ProductCard';
import { pictureWidth, sizedPicture } from '../pictureSize';
import { geometryBox, markerSet, notebook, pencil, sketchPad } from '@/test/fixtures';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock } };

jest.useFakeTimers();
const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

beforeEach(() => {
  appStore.remove('cart');
  appStore.remove('wishlist');
  router.push.mockReset();
});

test('a product bought one way goes straight into the cart, then shows "N in cart" with − and +', async () => {
  await render(<ProductCard product={notebook} />);
  expect(screen.getByText('Stationery')).toBeOnTheScreen();
  expect(screen.getByText('Red Notebook')).toBeOnTheScreen();
  expect(screen.getByText('₨120')).toBeOnTheScreen();
  await user().press(screen.getByRole('button', { name: 'Add Red Notebook to cart' }));
  expect(readCart()).toEqual([expect.objectContaining({ product_id: 2, quantity: 1, price: 120, image: notebook.image })]);
  expect(screen.getByText('1 in cart')).toBeOnTheScreen();
  await user().press(screen.getByRole('button', { name: 'One more Red Notebook' }));
  expect(screen.getByText('2 in cart')).toBeOnTheScreen();
  await user().press(screen.getByRole('button', { name: 'One less Red Notebook' }));
  await user().press(screen.getByRole('button', { name: 'One less Red Notebook' }));
  expect(readCart()).toEqual([]);
});

test('on sale: the % tag, the old price struck out and "Save ₨X"', async () => {
  await render(<ProductCard product={geometryBox} />);
  expect(screen.getByText('-33%')).toBeOnTheScreen();
  expect(screen.getByText('₨100')).toBeOnTheScreen();
  expect(screen.getByText('₨150')).toBeOnTheScreen();
  expect(screen.getByText('Save ₨50')).toBeOnTheScreen();
});

test('never past the stock: the server-style message says what is left', async () => {
  await render(<ProductCard product={{ ...notebook, stock: 1 }} />);
  await user().press(screen.getByRole('button', { name: 'Add Red Notebook to cart' }));
  await user().press(screen.getByRole('button', { name: 'One more Red Notebook' }));
  expect(screen.getByRole('alert')).toHaveTextContent('All the stock of this item is already in your cart.');
});

test('a product with sizes says "Choose size" and opens the options sheet', async () => {
  const open = jest.fn();
  await render(
    <OptionsContext.Provider value={open}>
      <ProductCard product={markerSet} index={3} />
    </OptionsContext.Provider>,
  );
  expect(screen.getByText('From')).toBeOnTheScreen();
  await user().press(screen.getByRole('button', { name: 'Choose size for Marker Set' }));
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ product: markerSet, index: 3, color: null }));
  expect(readCart()).toEqual([]);
});

test('swatches in a row of 3 ("+N" for the rest); picking a color adds a color-only product straight to the cart', async () => {
  const open = jest.fn();
  await render(
    <OptionsContext.Provider value={open}>
      <ProductCard product={pencil} />
    </OptionsContext.Provider>,
  );
  expect(screen.getByRole('button', { name: 'Choose color for Café Crème Pencil' })).toBeOnTheScreen();
  // 5 colors in a phone row of 3: two swatches and "+3" (lib/client/purchase.ts cardSwatches).
  expect(screen.getByText('+3')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Green' })).toBeNull();
  await user().press(screen.getByRole('button', { name: 'More colors of Café Crème Pencil' }));
  expect(open).toHaveBeenCalled();
  await user().press(screen.getByRole('button', { name: 'Blue' }));
  await user().press(screen.getByRole('button', { name: 'Add Café Crème Pencil in Blue to cart' }));
  expect(readCart()).toEqual([expect.objectContaining({ product_id: 9, color: 'Blue', quantity: 1 })]);
});

test('out of stock: the veil and a disabled button', async () => {
  await render(<ProductCard product={sketchPad} />);
  const button = screen.getByRole('button', { name: 'Out of stock: Sketch Pad' });
  expect(button).toBeDisabled();
  expect(screen.getAllByText('Out of stock')).toHaveLength(2);
});

test('the heart saves the product; the name opens the product screen', async () => {
  await render(<ProductCard product={notebook} />);
  await user().press(screen.getByRole('button', { name: 'Save Red Notebook to wishlist' }));
  expect(screen.getByRole('button', { name: 'Remove Red Notebook from wishlist', selected: true })).toBeOnTheScreen();
  await user().press(screen.getAllByRole('link', { name: 'Red Notebook' })[0]);
  expect(router.push).toHaveBeenCalledWith('/products/red-notebook');
});

test('one picture per card: the cover, or the placeholder without one', async () => {
  await render(
    <>
      <ProductCard product={notebook} />
      <ProductCard product={geometryBox} index={1} />
    </>,
  );
  expect(screen.getAllByTestId(/^card-image-2-photo$/)).toHaveLength(1);
  expect(screen.queryByTestId('card-image-7-photo')).toBeNull();
  expect(screen.getByTestId('card-image-7')).toBeOnTheScreen();
});

test('pictures ask for the website widths only, the smallest that fits', () => {
  expect(pictureWidth(158, 'product', 2)).toBe(320);
  expect(pictureWidth(158, 'product', 3)).toBe(480);
  expect(pictureWidth(358, 'product', 3)).toBe(1280);
  expect(pictureWidth(48, 'product', 2)).toBe(160);
  expect(pictureWidth(28, 'logo', 3)).toBe(112);
  expect(pictureWidth(52, 'logo', 2)).toBe(112);
  expect(sizedPicture(notebook.image!, 158, 'product', 2)).toBe('https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_320/v1/bdh/notebook.jpg');
  expect(sizedPicture('https://old-site.example/pen.jpg', 158, 'product', 2)).toBe('https://old-site.example/pen.jpg');
});

describe('what VoiceOver and TalkBack are told', () => {
  const said = watchAnnouncements();
  const liveRegions = () => screen.root!.queryAll((node) => typeof node.type === 'string' && node.props.accessibilityLiveRegion != null);

  test('added, the count after each − or +, and removed; the count has no live region', async () => {
    await render(<ProductCard product={notebook} />);
    await user().press(screen.getByRole('button', { name: 'Add Red Notebook to cart' }));
    await settleAnnouncements();
    await user().press(screen.getByRole('button', { name: 'One more Red Notebook' }));
    await settleAnnouncements();
    await user().press(screen.getByRole('button', { name: 'One less Red Notebook' }));
    await settleAnnouncements();
    expect(liveRegions()).toEqual([]);
    await user().press(screen.getByRole('button', { name: 'One less Red Notebook' }));
    await settleAnnouncements();
    expect(said()).toEqual(['Red Notebook added to your cart', '2 in cart', '1 in cart', 'Red Notebook removed from your cart']);
  });

  test('a refusal is said on each press, the same words again', async () => {
    await render(<ProductCard product={{ ...notebook, stock: 1 }} />);
    await user().press(screen.getByRole('button', { name: 'Add Red Notebook to cart' }));
    await settleAnnouncements();
    await user().press(screen.getByRole('button', { name: 'One more Red Notebook' }));
    await settleAnnouncements();
    await user().press(screen.getByRole('button', { name: 'One more Red Notebook' }));
    await settleAnnouncements();
    const refusal = 'All the stock of this item is already in your cart.';
    expect(said()).toEqual(['Red Notebook added to your cart', refusal, refusal]);
  });

  test('added from the options sheet: said once the sheet hands back', async () => {
    const open = jest.fn();
    await render(
      <OptionsContext.Provider value={open}>
        <ProductCard product={markerSet} />
      </OptionsContext.Provider>,
    );
    await user().press(screen.getByRole('button', { name: 'Choose size for Marker Set' }));
    expect(said()).toEqual([]);
    await act(async () => (open.mock.calls[0][0] as { onAdded: () => void }).onAdded());
    await settleAnnouncements();
    expect(said()).toEqual(['Marker Set added to your cart']);
  });

  test('the heart: saved, then removed', async () => {
    await render(<ProductCard product={notebook} />);
    await user().press(screen.getByRole('button', { name: 'Save Red Notebook to wishlist' }));
    await settleAnnouncements();
    await user().press(screen.getByRole('button', { name: 'Remove Red Notebook from wishlist' }));
    await settleAnnouncements();
    expect(said()).toEqual(['Red Notebook saved to your wishlist', 'Red Notebook removed from your wishlist']);
  });
});
