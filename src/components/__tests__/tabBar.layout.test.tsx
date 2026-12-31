// The bottom tab bar on small, normal and large phones and at every text size (src/test/layout.ts), and
// its highlight: the same butter pad for all five tabs.
import { act, render, screen } from '@testing-library/react-native';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { StyleSheet, type ViewStyle } from 'react-native';

import { addToCart, clearCart } from '@/cart/cart';
import { TabBar, TABS } from '@/components/TabBar';
import { layoutOf, layoutProblems, PHONES, setPhone, type Box } from '@/test/layout';
import { colors } from '@/theme/tokens';

const NAMES = TABS.map((tab) => tab.label.toLowerCase());
/** Under the bar: nothing, the gesture bar and the three buttons of Android. */
const SYSTEM_BARS = [0, 24, 48];

function bar(open: number, bottom = 48) {
  const props = {
    state: { index: open, routes: TABS.map((tab) => ({ key: tab.route, name: tab.route })) },
    emitter: { emit: () => ({ defaultPrevented: false }) },
    navigateToTab: () => undefined,
    insets: { top: 0, left: 0, right: 0, bottom },
  } as unknown as BottomTabBarProps;
  return <TabBar {...props} />;
}

async function putInCart(count: number) {
  await act(async () => {
    clearCart();
    addToCart({ id: 3, name: 'Ball Pen (Blue)', price: 20, image: '' }, count);
  });
}

afterEach(() => putInCart(0));

const padLook = (name: string) => {
  const { opacity, transform, ...shape } = StyleSheet.flatten(screen.getByTestId(`tab-${name}-pad`).props.style) as ViewStyle;
  return { opacity, transform, shape };
};

test('the highlight is the same for all five: one butter pill each, there from the start, of which only the open tab’s shows', async () => {
  const { rerender } = await render(bar(0));
  const { shape } = padLook('home');
  expect(shape).toMatchObject({ backgroundColor: colors.butter, borderRadius: 999 });
  for (const open of [0, 1, 2, 3, 4, 0]) {
    await rerender(bar(open));
    const looks = NAMES.map(padLook);
    expect(looks.map((look) => look.shape)).toEqual(NAMES.map(() => shape));
    expect(looks.map((look) => look.opacity)).toEqual(NAMES.map((_, index) => (index === open ? 1 : 0)));
    expect(screen.getAllByRole('tab', { selected: true })).toHaveLength(1);
    expect(screen.getByRole('tab', { name: TABS[open].label, selected: true })).toBeOnTheScreen();
  }
});

const right = (box: Box) => box.x + box.width;
const bottom = (box: Box) => box.y + box.height;

test.each(PHONES)('$width dp, text × $fontScale: whole labels in line, equal pads, big targets, and a badge that covers nothing', async (phone) => {
  await setPhone(phone);
  await render(bar(0));
  for (const count of [0, 1, 12, 120]) {
    await putInCart(count);
    const boxes = await layoutOf(phone);
    expect(await layoutProblems(phone)).toEqual([]);

    const tabs = NAMES.map((name) => boxes.find((box) => box.testID === `tab-${name}`)!);
    const pads = NAMES.map((name) => boxes.find((box) => box.testID === `tab-${name}-pad`)!);
    const icons = tabs.map((tab) => boxes.find((box) => box.kind === 'icon' && box.x > tab.x && right(box) < right(tab))!);
    const labels = TABS.map((tab) => boxes.find((box) => box.kind === 'text' && box.name === tab.label)!);
    // In whole dp: each lands on the phone's own pixels.
    const same = (values: number[]) => expect(values.map(Math.round)).toEqual(values.map(() => Math.round(values[0])));
    for (const row of [pads, icons, labels]) {
      same(row.map((box) => box.y));
      same(row.map((box) => box.height));
    }
    same(pads.map((box) => box.width));
    for (const tab of tabs) {
      expect(tab.width).toBeGreaterThanOrEqual(48);
      expect(tab.height).toBeGreaterThanOrEqual(48);
    }

    const badge = boxes.find((box) => box.testID === 'tab-cart-badge');
    expect(badge !== undefined).toBe(count > 0);
    if (!badge) continue;
    // Inside its white ring: clear of the cart (drawn up to 21.9 of its 24 units), of the label and of Account's pad.
    const ring = badge.border;
    const cart = icons[NAMES.indexOf('cart')];
    expect(badge.x + ring).toBeGreaterThanOrEqual(cart.x + (cart.width * 21.9) / 24);
    expect(bottom(badge)).toBeLessThanOrEqual(labels[NAMES.indexOf('cart')].y);
    expect(right(badge) - ring).toBeLessThanOrEqual(pads[NAMES.indexOf('account')].x + 0.5);
    expect(badge.y).toBeGreaterThanOrEqual(0);
  }
});

test.each(SYSTEM_BARS)('the labels stay above %i dp of system buttons or gesture bar', async (system) => {
  const phone = { width: 360, fontScale: 2 };
  await setPhone(phone);
  await render(bar(0, system));
  const boxes = await layoutOf(phone);
  const whole = Math.max(...boxes.map(bottom));
  const labels = boxes.filter((box) => box.kind === 'text');
  expect(labels).toHaveLength(5);
  for (const label of labels) expect(whole - bottom(label)).toBeGreaterThanOrEqual(system);
});
