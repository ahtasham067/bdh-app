// Home on small, normal and large phones and at every text size (src/test/layout.ts): "Visit us" and
// "Call us", the store hours, the footer above the tab bar, and the page as a whole.
import { render, screen } from '@testing-library/react-native';
import { ScrollView, StyleSheet, type ViewStyle } from 'react-native';

import { SearchButton } from '@/components/ui/SearchField';
import { CallCard, FindUsCard, HomeFooter, HoursCard, OutletsCard, WhatsAppBand } from '@/components/home/HomeSections';
import { DEFAULT_STORE_HOURS } from '@/lib/store-hours';
import { STORE_CONTACT, STORE_OUTLETS } from '@/lib/store-contact';
import { geometryBox, HARD_HOURS, LONG, LONG_NAMES, markerSet, notebook, pencil, sketchPad } from '@/test/fixtures';
import { layoutOf, PHONES, problemsOnPhones, setPhone, type Box } from '@/test/layout';
import { page, renderWithProviders, serveApi } from '@/test/render';
import { space } from '@/theme/tokens';

import HomeScreen from '../../../../app/(tabs)/(home)/index';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), canGoBack: () => false, replace: jest.fn() }, useIsFocused: () => true }));

/** "8:00 AM – 9:00 PM", or half of a day with a break: "8:00 – 11:00 AM and". */
const WHOLE_OPENING = /^\d+:\d\d(\u00a0[AP]M)? – \d+:\d\d\u00a0[AP]M( and)?$/;
const right = (box: Box) => box.x + box.width;
const bottom = (box: Box) => box.y + box.height;
/** On Home's own side padding, as the page draws them. */
const onPage = (card: React.ReactElement) => <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg }}>{card}</ScrollView>;

test.each([
  ['Our outlets', <OutletsCard key="outlets" />],
  ['Find us', <FindUsCard key="find" />],
  ['Call, WhatsApp or email', <CallCard key="call" />],
  ['the WhatsApp band', <WhatsAppBand key="band" />],
  ['Store hours, as the shop has them', <HoursCard key="hours" hours={DEFAULT_STORE_HOURS} showNote />],
  ['Store hours, the hardest an admin can set', <HoursCard key="hard" hours={HARD_HOURS} showNote />],
])('%s: nothing cut, overlapping, outside its card or too small to tap, on any phone', async (_, card) => {
  await render(onPage(card));
  expect(await problemsOnPhones()).toEqual({});
});

test.each(PHONES)('$width dp, text × $fontScale: the hours beside their days or whole under them, the map links to the card’s text', async (phone) => {
  await setPhone(phone);
  await render(
    onPage(
      <>
        <HoursCard hours={DEFAULT_STORE_HOURS} />
        <OutletsCard />
      </>,
    ),
  );
  const boxes = await layoutOf(phone);
  const lines = boxes.filter((box) => box.kind === 'text' && /[AP]M/.test(box.name)).flatMap((box) => box.lines ?? []);
  // An opening stays whole; only 200% on the smallest phone has no room for one, and it breaks between its two times.
  for (const line of lines) expect(line.trim()).toMatch(phone.width / phone.fontScale > 160 ? WHOLE_OPENING : /^(\d|and$)/);
  expect(lines.length).toBeGreaterThanOrEqual(3);
  const links = boxes.filter((box) => box.kind === 'text' && box.name === 'Open in Google Maps');
  expect(links).toHaveLength(STORE_OUTLETS.length);
  for (const [index, outlet] of STORE_OUTLETS.entries()) {
    const name = boxes.find((box) => box.kind === 'text' && box.name === outlet.name)!;
    expect(links[index].x).toBeCloseTo(name.x, 0);
  }
});

test.each(PHONES)('$width dp, text × $fontScale: Call and Chat on WhatsApp fill their card, side by side or one under the other', async (phone) => {
  await setPhone(phone);
  await render(onPage(<CallCard />));
  const boxes = await layoutOf(phone);
  const card = boxes.find((box) => box.testID === 'call-card')!;
  const [call, chat] = ['Call', 'Chat on WhatsApp'].map((name) => boxes.find((box) => box.kind === 'control' && box.name === name)!);
  const inner = { left: card.x + space.lg, right: right(card) - space.lg };
  expect(call.x).toBeCloseTo(inner.left, 0);
  expect(right(chat)).toBeCloseTo(inner.right, 0);
  if (chat.y > call.y) {
    expect(right(call)).toBeCloseTo(inner.right, 0);
    expect(chat.x).toBeCloseTo(inner.left, 0);
  }
  const email = boxes.find((box) => box.kind === 'text' && box.name === STORE_CONTACT.email)!;
  expect(right(email)).toBeLessThanOrEqual(inner.right + 0.5);
  // On one line, or broken before its @; only 200% on the smallest phone has no room for the name on one.
  if (phone.width / phone.fontScale > 160) expect(email.lines!.length === 1 || email.lines![1].startsWith('@')).toBe(true);
});

/** How far a round corner reaches in from the side, this far above the bottom. */
const cornerReach = (radius: number, above: number) => radius - Math.sqrt(radius ** 2 - (radius - Math.min(above, radius)) ** 2);

test.each(PHONES)('$width dp, text × $fontScale: the search pill’s round corners stay clear of its words', async (phone) => {
  await setPhone(phone);
  await render(onPage(<SearchButton onPress={jest.fn()} />));
  const boxes = await layoutOf(phone);
  const pill = boxes.find((box) => box.testID === 'home-search')!;
  const words = boxes.find((box) => box.kind === 'text')!;
  const style = StyleSheet.flatten(screen.getByTestId('home-search').props.style as ViewStyle);
  const radius = Math.min(Number(style?.borderRadius), pill.height / 2);
  // A "p" ends about 0.15 of its size above the bottom of its line.
  const above = bottom(pill) - bottom(words) + 0.15 * 16 * phone.fontScale;
  expect(cornerReach(radius, above)).toBeLessThan(words.x - pill.x);
});

const home = () => {
  serveApi({
    '/api/categories': ['Stationery', 'Art Supplies', 'Toys and Games', 'Office Supplies', 'School Bags', 'Party Decorations'].map((name, i) => ({
      id: i + 1,
      name,
    })),
    '/api/brands': Array.from({ length: 12 }, (_, i) => ({
      id: i + 1,
      name: `Brand ${i + 1}`,
      slug: `brand-${i + 1}`,
      description: null,
      productCount: 9,
      active: true,
    })),
    '/api/products': (url: URL) =>
      page(url.searchParams.get('featured') ? [geometryBox, { ...notebook, name: LONG.product }] : [pencil, markerSet, geometryBox, sketchPad], 2),
    '/api/settings': { freeDeliveryThreshold: 4000, urgentEnabled: true, storeHours: DEFAULT_STORE_HOURS },
    '/api/ordering': { open: true, today: '2026-11-22', message: null, nextOpenLabel: null },
  });
  return renderWithProviders(<HomeScreen />);
};

test('the whole page: nothing cut, overlapping, past an edge or too small to tap, on any phone', async () => {
  await home();
  await screen.findByText('Featured products');
  await screen.findAllByText('Art Supplies');
  expect(await problemsOnPhones(LONG_NAMES)).toEqual({});
}, 30_000);

test('the footer ends the page as the website’s does: edge to edge, round on top only, down to the tab bar', async () => {
  await home();
  await screen.findByText('Featured products');
  const { borderTopLeftRadius, borderTopRightRadius, ...style } = StyleSheet.flatten(screen.getByTestId('home-footer').props.style) as ViewStyle;
  expect(borderTopLeftRadius).toBeGreaterThan(0);
  expect(borderTopRightRadius).toBe(borderTopLeftRadius);
  for (const corner of ['borderRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius', 'borderWidth'] as const) expect(style[corner]).toBeUndefined();
  for (const phone of PHONES) {
    await setPhone(phone);
    const boxes = await layoutOf(phone);
    const footer = boxes.find((box) => box.testID === 'home-footer')!;
    expect([footer.x, right(footer)].map(Math.round)).toEqual([0, phone.width]);
    // Nothing under it: no strip of the page's own colour between the footer and the tab bar.
    const last = Math.max(...boxes.filter((box) => box.scroller === footer.scroller).map(bottom));
    expect(bottom(footer)).toBeCloseTo(last, 0);
    expect(bottom(footer.parent!)).toBeCloseTo(bottom(footer), 0);
  }
});

test('the footer alone, with the longest category names', async () => {
  await render(onPage(<HomeFooter categories={['Party Decorations', 'Toys and Games', 'Office Supplies']} />));
  expect(await problemsOnPhones()).toEqual({});
});
