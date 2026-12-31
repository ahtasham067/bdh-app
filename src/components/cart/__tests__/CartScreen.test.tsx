import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, screen, userEvent, waitFor, within } from '@testing-library/react-native';
import { Keyboard, StyleSheet } from 'react-native';

import { addToCart, readCart, type CartItem } from '@/cart/cart';
import { BillRows } from '@/components/cart/BillRows';
import { CartScreen, OFFLINE_ORDER_MESSAGE } from '@/components/cart/CartScreen';
import { OFFLINE_MESSAGE } from '@/offline/reachability';
import { appStore } from '@/storage/kv';
import { settleAnnouncements, watchAnnouncements } from '@/test/announce';
import { renderWithProviders, reply, serveApi, servedRequests } from '@/test/render';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
const { router } = jest.requireMock('expo-router') as { router: { push: jest.Mock; navigate: jest.Mock } };

const geometry: CartItem = { id: 4, product_id: 4, name: 'Geometry Box', price: '100', image: undefined };
const notebook: CartItem = { id: 7, product_id: 7, name: 'Red Notebook', price: '120', image: undefined };

const quotedLine = (productId: number, title: string, unitPrice: number, quantity: number, extra: Record<string, unknown> = {}) => ({
  productId,
  title,
  name: title,
  purchase: 'single',
  unitPrice,
  originalPrice: unitPrice,
  quantity,
  available: null,
  problems: [],
  priceChanged: false,
  ...extra,
});

const quote = (overrides: Record<string, unknown> = {}) => ({
  ok: true,
  lines: [quotedLine(4, 'Geometry Box', 100, 4), quotedLine(7, 'Red Notebook', 120, 4)],
  subtotal: 880,
  deliveryCharges: null,
  roundingAdjustment: null,
  total: null,
  deliveryType: 'delivery',
  delivery: { status: 'needs_city', city: null, free: false, message: 'Please choose your city from the list, so we can work out the delivery charge.' },
  freeDeliveryThreshold: 2000,
  minimumOrderAmount: 0,
  ...overrides,
});

const open = { open: true, message: null, today: '2026-11-23', todayLabel: 'Today', options: [] };

beforeEach(() => {
  appStore.remove('cart');
  appStore.remove('closureNoticeSeen');
  router.push.mockReset();
  router.navigate.mockReset();
});
afterEach(() => act(async () => onlineManager.setOnline(true)));

const fill = () => {
  addToCart(geometry, 4);
  addToCart(notebook, 4);
};

test('an empty cart says so, with Continue shopping', async () => {
  serveApi({ '/api/ordering': open });
  await renderWithProviders(<CartScreen />);
  expect(screen.getByText('Your cart is empty')).toBeOnTheScreen();
  expect(screen.getByText('Start shopping to add items to your cart')).toBeOnTheScreen();
  await userEvent.press(screen.getByRole('button', { name: 'Continue shopping' }));
  expect(router.navigate).toHaveBeenCalledWith('/products');
});

test('the lines, the server’s bill, the delivery notes and Proceed to checkout', async () => {
  fill();
  serveApi({ 'POST /api/cart/quote': quote(), '/api/ordering': open });
  await renderWithProviders(<CartScreen />);
  expect(await screen.findByLabelText('Delivery charges, At checkout')).toBeOnTheScreen();
  expect(screen.getByLabelText('Subtotal, ₨880')).toBeOnTheScreen();
  expect(screen.getAllByLabelText('Total, ₨880 + delivery').length).toBeGreaterThan(0);
  expect(screen.getByText('Add ₨1,120 more for free delivery.')).toBeOnTheScreen();
  expect(screen.getByText("Delivery: worked out at checkout from your city and your parcel's weight; free on orders of ₨2,000 or more")).toBeOnTheScreen();
  expect(screen.getByText('Delivery will be available within 7 days')).toBeOnTheScreen();
  expect(screen.getByText('Or pick up from our shop (Urdu Bazar, Sahiwal) for free')).toBeOnTheScreen();
  expect(screen.getByText('Cash on delivery available')).toBeOnTheScreen();
  expect(screen.queryByText('Rounding adjustment')).toBeNull();
  const line = within(screen.getByTestId('cart-line-1'));
  expect(line.getByText('Red Notebook')).toBeOnTheScreen();
  expect(line.getByText('₨480')).toBeOnTheScreen();
  const request = servedRequests().find((entry) => entry.url.pathname === '/api/cart/quote')!;
  expect(request.body).toEqual({
    items: [
      { id: 4, product_id: 4, name: 'Geometry Box', price: '100', quantity: 4 },
      { id: 7, product_id: 7, name: 'Red Notebook', price: '120', quantity: 4 },
    ],
  });
  await userEvent.press(screen.getByRole('button', { name: 'Proceed to checkout' }));
  expect(router.push).toHaveBeenCalledWith('/checkout');
});

test('below the minimum order and a line that needs attention: checkout waits', async () => {
  fill();
  serveApi({
    'POST /api/cart/quote': quote({
      ok: false,
      minimumOrderAmount: 1000,
      lines: [
        quotedLine(4, 'Geometry Box', 100, 4),
        quotedLine(7, 'Red Notebook', 120, 4, { available: 3, problems: ['Only 3 pieces of "Red Notebook" are available.'] }),
      ],
    }),
    '/api/ordering': open,
  });
  await renderWithProviders(<CartScreen />);
  expect(await screen.findByText('Minimum order ₨1,000')).toBeOnTheScreen();
  expect(screen.getByText("Add ₨120 more to reach the minimum order of ₨1,000. Delivery charges don't count toward it.")).toBeOnTheScreen();
  expect(screen.getByText('Only 3 pieces of "Red Notebook" are available.')).toBeOnTheScreen();
  expect(screen.getByText('One item needs your attention before checkout. Please see the item above.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Proceed to checkout' })).toBeDisabled();
});

test('a day off: the cart’s own notice (no dialog, as the website shows no banner on the cart), and checkout held', async () => {
  fill();
  serveApi({
    'POST /api/cart/quote': quote(),
    '/api/ordering': {
      open: false,
      message: null,
      today: '2026-11-23',
      todayLabel: 'Today',
      nextOpenDate: '2026-11-24',
      nextOpenLabel: 'tomorrow',
      options: [],
    },
  });
  await renderWithProviders(<CartScreen />);
  expect(await screen.findByText('The shop is closed today')).toBeOnTheScreen();
  expect(screen.getByText(/ Your cart is kept for then\.$/)).toBeOnTheScreen();
  expect(screen.queryByText(/You can still browse the shop/)).toBeNull();
  expect(screen.queryByTestId('closure-dialog')).toBeNull();
  expect(screen.getByRole('button', { name: 'Proceed to checkout' })).toBeDisabled();
});

test('offline: the saved prices, nothing asked, and checkout off with its message', async () => {
  fill();
  serveApi({ 'POST /api/cart/quote': quote(), '/api/ordering': open });
  await act(async () => onlineManager.setOnline(false));
  await renderWithProviders(<CartScreen />);
  expect(screen.getByText('Prices will be checked when you’re online.')).toBeOnTheScreen();
  expect(screen.getByText('You’re offline. Connect to the internet to check prices and place your order.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Proceed to checkout' })).toBeDisabled();
  expect(screen.getByLabelText('Subtotal, ₨880')).toBeOnTheScreen();
  expect(servedRequests().some((entry) => entry.url.pathname === '/api/cart/quote')).toBe(false);
});

test('a changed price: the cart takes it and says so', async () => {
  fill();
  serveApi({
    'POST /api/cart/quote': quote({
      lines: [
        quotedLine(4, 'Geometry Box', 90, 4, { priceChanged: true, problems: ['The price of "Geometry Box" has changed to ₨90.'] }),
        quotedLine(7, 'Red Notebook', 120, 4),
      ],
    }),
    '/api/ordering': open,
  });
  await renderWithProviders(<CartScreen />);
  expect(await screen.findByText('Some prices have changed')).toBeOnTheScreen();
  expect(screen.getByText('The price of “Geometry Box” is now ₨90. Your cart shows the current prices.')).toBeOnTheScreen();
  expect(readCart()[0].price).toBe(90);
});

test('the stepper stops at the stock, says why, and the bin removes the line', async () => {
  fill();
  serveApi({
    'POST /api/cart/quote': quote({ lines: [quotedLine(4, 'Geometry Box', 100, 4, { available: 4 }), quotedLine(7, 'Red Notebook', 120, 4)] }),
    '/api/ordering': open,
  });
  await renderWithProviders(<CartScreen />);
  expect(await screen.findByText("That's all we have: 4 pieces in stock.")).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'One more Geometry Box' })).toBeDisabled();
  await userEvent.press(screen.getByRole('button', { name: 'One less Geometry Box' }));
  expect(readCart()[0].quantity).toBe(3);
  await userEvent.press(screen.getByRole('button', { name: 'Remove Red Notebook' }));
  expect(readCart().map((line) => line.name)).toEqual(['Geometry Box']);
});

test('the bill: rounding only when it isn’t ₨0, and the shop to confirm the charge', async () => {
  await renderWithProviders(<BillRows subtotal={1108.6} delivery="₨61.50 (4.1 km)" roundingAdjustment={-0.1} total={1170} />);
  expect(screen.getByLabelText('Rounding adjustment, −₨0.10')).toBeOnTheScreen();
  expect(screen.getByLabelText('Total, ₨1,170')).toBeOnTheScreen();
  await renderWithProviders(<BillRows subtotal={1110} delivery="To be confirmed" roundingAdjustment={0} total={1110} plusDelivery />);
  expect(screen.queryByText('Rounding adjustment')).toBeNull();
  expect(screen.getByLabelText('Total, ₨1,110 + delivery')).toBeOnTheScreen();
});

describe('a typed quantity (the website’s “Quantity of …” field)', () => {
  const stocked = () =>
    serveApi({
      'POST /api/cart/quote': quote({ lines: [quotedLine(4, 'Geometry Box', 100, 4, { available: 4 }), quotedLine(7, 'Red Notebook', 120, 4)] }),
      '/api/ordering': open,
    });
  const field = (name: string) => screen.getByLabelText(`Quantity of ${name}`);
  // fireEvent is async (it acts itself): awaited, so its act scope closes before the next step.
  const typeIn = async (name: string, text: string) => {
    await fireEvent.changeText(field(name), text);
  };
  const endEditing = async (name: string) => {
    await fireEvent(field(name), 'endEditing');
  };

  test('above the stock: the limit, its message, and the field shows what was kept', async () => {
    fill();
    stocked();
    await renderWithProviders(<CartScreen />);
    await screen.findByText("That's all we have: 4 pieces in stock.");
    await typeIn('Geometry Box', '9');
    expect(field('Geometry Box').props.value).toBe('9');
    await endEditing('Geometry Box');
    expect(screen.getByText('Only 4 pieces are available.')).toBeOnTheScreen();
    expect(readCart()[0].quantity).toBe(4);
    expect(field('Geometry Box').props.value).toBe('4');
  });

  test('digits only; nothing typed is the line’s minimum', async () => {
    fill();
    stocked();
    await renderWithProviders(<CartScreen />);
    await screen.findByText("That's all we have: 4 pieces in stock.");
    await typeIn('Red Notebook', '-3a');
    expect(field('Red Notebook').props.value).toBe('3');
    await endEditing('Red Notebook');
    expect(readCart()[1].quantity).toBe(3);
    await typeIn('Red Notebook', '');
    await endEditing('Red Notebook');
    expect(readCart()[1].quantity).toBe(1);
    expect(field('Red Notebook').props.value).toBe('1');
  });

  test('a bulk line under its minimum: the website’s message and the minimum', async () => {
    addToCart({ id: 9, product_id: 9, name: 'Eraser Box', price: '20', purchase: 'bulk', bulkMin: 12 } as CartItem, 12);
    serveApi({
      'POST /api/cart/quote': quote({ lines: [quotedLine(9, 'Eraser Box', 20, 12, { purchase: 'bulk', minQuantity: 12 })], subtotal: 240 }),
      '/api/ordering': open,
    });
    await renderWithProviders(<CartScreen />);
    await screen.findByLabelText('Subtotal, ₨240');
    await typeIn('Eraser Box (Bulk)', '5');
    await endEditing('Eraser Box (Bulk)');
    expect(screen.getByText('Bulk orders start at 12 pieces.')).toBeOnTheScreen();
    expect(readCart()[0].quantity).toBe(12);
  });

  test('Proceed to checkout with a number still being typed: applied, said why, and the cart stays', async () => {
    fill();
    stocked();
    await renderWithProviders(<CartScreen />);
    await screen.findByText("That's all we have: 4 pieces in stock.");
    await typeIn('Geometry Box', '9');
    await userEvent.press(screen.getByRole('button', { name: 'Proceed to checkout' }));
    expect(readCart()[0].quantity).toBe(4);
    expect(screen.getByText('Only 4 pieces are available.')).toBeOnTheScreen();
    expect(router.push).not.toHaveBeenCalled();
    await userEvent.press(screen.getByRole('button', { name: 'Proceed to checkout' }));
    expect(router.push).toHaveBeenCalledWith('/checkout');
  });

  test('the keyboard closing (Android’s back) applies the number', async () => {
    const listen = jest.spyOn(Keyboard, 'addListener');
    try {
      fill();
      stocked();
      await renderWithProviders(<CartScreen />);
      await screen.findByText("That's all we have: 4 pieces in stock.");
      await typeIn('Red Notebook', '2');
      const hidden = listen.mock.calls.filter(([event]) => event === 'keyboardDidHide').at(-1)![1];
      await act(async () => hidden({} as never));
      expect(readCart()[1].quantity).toBe(2);
      expect(field('Red Notebook').props.value).toBe('2');
    } finally {
      listen.mockRestore();
    }
  });

  test('a removed line takes its typed number with it', async () => {
    fill();
    stocked();
    await renderWithProviders(<CartScreen />);
    await screen.findByText("That's all we have: 4 pieces in stock.");
    await typeIn('Red Notebook', '9');
    await userEvent.press(screen.getByRole('button', { name: 'Remove Red Notebook' }));
    await act(async () => {
      addToCart(notebook, 1);
    });
    expect(field('Red Notebook').props.value).toBe('1');
    await userEvent.press(screen.getByRole('button', { name: 'Proceed to checkout' }));
    expect(readCart()[1].quantity).toBe(1);
  });

  test('a 48-point field; the name opens the product', async () => {
    fill();
    stocked();
    await renderWithProviders(<CartScreen />);
    const style = StyleSheet.flatten(field('Geometry Box').props.style);
    expect(style.minWidth).toBeGreaterThanOrEqual(48);
    expect(style.minHeight).toBeGreaterThanOrEqual(48);
    const link = screen.getByRole('link', { name: 'Geometry Box' });
    const linkStyle = StyleSheet.flatten(link.props.style);
    expect(linkStyle.minHeight + link.props.hitSlop.top + link.props.hitSlop.bottom).toBeGreaterThanOrEqual(48);
    expect(linkStyle.minWidth).toBeGreaterThanOrEqual(48);
    await userEvent.press(link);
    expect(router.push).toHaveBeenCalledWith('/products/4');
  });
});

test('while the server checks the cart: "Checking prices and stock…"', async () => {
  fill();
  let answer!: () => void;
  const held = new Promise<void>((resolve) => (answer = resolve));
  const quoted = quote();
  serveApi({
    'POST /api/cart/quote': async () => {
      await held;
      return quoted;
    },
    '/api/ordering': open,
  });
  await renderWithProviders(<CartScreen />);
  expect(await screen.findByText('Checking prices and stock…')).toBeOnTheScreen();
  // Answered at the end, so the quote's 15 s time-out doesn't outlive the test.
  await act(async () => answer());
});

describe('what VoiceOver and TalkBack are told', () => {
  const said = watchAnnouncements();
  const needsAttention = (available: number) =>
    quote({
      ok: false,
      lines: [
        quotedLine(4, 'Geometry Box', 100, 4),
        quotedLine(7, 'Red Notebook', 120, 4, { available, problems: [`Only ${available} pieces of "Red Notebook" are available.`] }),
      ],
    });

  test('a quote with a problem: the line’s problem and the cart’s line, in one announcement', async () => {
    fill();
    serveApi({ 'POST /api/cart/quote': needsAttention(3), '/api/ordering': open });
    await renderWithProviders(<CartScreen />);
    await screen.findByText('Only 3 pieces of "Red Notebook" are available.');
    await settleAnnouncements();
    expect(said()).toEqual(['Only 3 pieces of "Red Notebook" are available. One item needs your attention before checkout. Please see the item above.']);
  });

  test('a line removed while another has a problem: the removal is said, the problem not again through the new quote', async () => {
    fill();
    addToCart({ id: 9, product_id: 9, name: 'Blue Pen', price: '30', image: undefined }, 1);
    const withPen = (lines: unknown[]) => quote({ ok: false, lines });
    const problem = quotedLine(7, 'Red Notebook', 120, 4, { available: 3, problems: ['Only 3 pieces of "Red Notebook" are available.'] });
    let release: () => void = () => undefined;
    serveApi({
      'POST /api/cart/quote': (_url: URL, request: { body: unknown }) => {
        const asked = (request.body as { items: { product_id: number }[] }).items.map((item) => item.product_id);
        const answer = withPen(
          [quotedLine(4, 'Geometry Box', 100, 4), problem, quotedLine(9, 'Blue Pen', 30, 1)].filter((line) => asked.includes(line.productId)),
        );
        return asked.includes(9) ? answer : new Promise((resolve) => (release = () => resolve(answer)));
      },
      '/api/ordering': open,
    });
    await renderWithProviders(<CartScreen />);
    await screen.findByText('Only 3 pieces of "Red Notebook" are available.');
    await settleAnnouncements();
    const first = said();
    expect(first).toHaveLength(1);
    await userEvent.press(screen.getByRole('button', { name: 'Remove Blue Pen' }));
    await settleAnnouncements();
    // The problem has gone with the old quote; the new one is asked for 250 ms later, and held.
    expect(screen.queryByText('Only 3 pieces of "Red Notebook" are available.')).toBeNull();
    await waitFor(() => expect(servedRequests().filter((request) => request.url.pathname === '/api/cart/quote')).toHaveLength(2));
    await act(async () => release());
    await screen.findByText('Only 3 pieces of "Red Notebook" are available.');
    await settleAnnouncements();
    expect(said()).toEqual([...first, 'Blue Pen removed from your cart']);
  });

  test('a problem that changes after a quantity change is said again', async () => {
    fill();
    let available = 3;
    serveApi({ 'POST /api/cart/quote': () => needsAttention(available), '/api/ordering': open });
    await renderWithProviders(<CartScreen />);
    await screen.findByText('Only 3 pieces of "Red Notebook" are available.');
    await settleAnnouncements();
    available = 2;
    await userEvent.press(screen.getByRole('button', { name: 'One less Red Notebook' }));
    await screen.findByText('Only 2 pieces of "Red Notebook" are available.');
    await settleAnnouncements();
    expect(said()).toEqual([
      'Only 3 pieces of "Red Notebook" are available. One item needs your attention before checkout. Please see the item above.',
      'Quantity 3 pieces',
      'Only 2 pieces of "Red Notebook" are available.',
    ]);
  });

  test('the stepper says the new quantity after its own press; a typed one when applied, however; each refusal; no live region', async () => {
    const listen = jest.spyOn(Keyboard, 'addListener');
    try {
      fill();
      serveApi({
        'POST /api/cart/quote': quote({
          lines: [quotedLine(4, 'Geometry Box', 100, 4, { available: 4 }), quotedLine(7, 'Red Notebook', 120, 4, { available: 6 })],
        }),
        '/api/ordering': open,
      });
      await renderWithProviders(<CartScreen />);
      await screen.findByText("That's all we have: 4 pieces in stock.");
      await settleAnnouncements();
      expect(said()).toEqual([]);
      const box = () => screen.getByLabelText('Quantity of Red Notebook');
      await userEvent.press(screen.getByRole('button', { name: 'One less Geometry Box' }));
      await settleAnnouncements();
      // Typed above the stock, twice: the same words each time.
      for (let attempt = 0; attempt < 2; attempt++) {
        await fireEvent.changeText(box(), '9');
        await fireEvent(box(), 'endEditing');
        await settleAnnouncements();
      }
      // Typed, then the keyboard closed (Android’s back): no end of editing, still said.
      await fireEvent.changeText(box(), '2');
      const hidden = listen.mock.calls.filter(([event]) => event === 'keyboardDidHide').at(-1)![1];
      await act(async () => hidden({} as never));
      await settleAnnouncements();
      expect(readCart()[1].quantity).toBe(2);
      // The field's end of editing after the keyboard has applied it: nothing more.
      await fireEvent(box(), 'endEditing');
      await settleAnnouncements();
      expect(said()).toEqual(['Quantity 3 pieces', 'Only 6 pieces are available.', 'Only 6 pieces are available.', 'Quantity 2 pieces']);
      expect(screen.root!.queryAll((node) => typeof node.type === 'string' && node.props.accessibilityLiveRegion != null)).toEqual([]);
    } finally {
      listen.mockRestore();
    }
  });

  test('the quote’s error: its message, without Try again; offline, the banner only; a day off, nothing', async () => {
    fill();
    let failing = true;
    serveApi({
      'POST /api/cart/quote': () => (failing ? reply(500, { error: 'Internal Server Error' }) : quote()),
      '/api/ordering': { ...open, open: false, nextOpenDate: '2026-11-24', nextOpenLabel: 'tomorrow' },
    });
    await renderWithProviders(<CartScreen />);
    await screen.findByRole('button', { name: 'Try again' }, { timeout: 15000 });
    await settleAnnouncements();
    expect(said()).toEqual(['Something went wrong on our end while trying to check the prices and stock of your cart. Please try again in a moment.']);
    failing = false;
    await act(async () => onlineManager.setOnline(false));
    await screen.findByText(OFFLINE_ORDER_MESSAGE);
    await settleAnnouncements();
    expect(said().slice(1)).toEqual([OFFLINE_MESSAGE]);
  });

  test('below the minimum: its title and text said together; a changed price said', async () => {
    fill();
    serveApi({
      'POST /api/cart/quote': quote({
        minimumOrderAmount: 1000,
        lines: [
          quotedLine(4, 'Geometry Box', 90, 4, { priceChanged: true, problems: ['The price of "Geometry Box" has changed to ₨90.'] }),
          quotedLine(7, 'Red Notebook', 120, 4),
        ],
      }),
      '/api/ordering': open,
    });
    await renderWithProviders(<CartScreen />);
    await screen.findByText('Some prices have changed');
    await settleAnnouncements();
    expect(said().join(' | ')).toContain('Some prices have changed. The price of “Geometry Box” is now ₨90. Your cart shows the current prices.');
    expect(said().join(' | ')).toContain("Minimum order ₨1,000. Add ₨120 more to reach the minimum order of ₨1,000. Delivery charges don't count toward it.");
  });
});
