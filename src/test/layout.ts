// Where everything on a rendered screen lands on a phone of a given width and text size, worked out by
// Yoga (the layout engine React Native itself uses) with Nunito's real letter widths (textWidth.ts).
// RNTL alone knows the styles but not the places, so a test at "320 dp" would prove nothing without it.
//   await renderWithProviders(<CartScreen />);
//   expect(await problemsOnPhones()).toEqual({});
// A block on its own goes in a ScrollView, as on its screen: outside one it is squeezed into the phone's height.
import { act, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet, type TextStyle, type ViewStyle } from 'react-native';
import type { Node as YogaNode, Yoga } from 'yoga-layout/load';

import { naturalLineHeight, textWidth } from '@/test/textWidth';

/** The phones the layout is checked on: small, normal and large, at 100%, 130% and Android's largest 200%. */
export const WIDTHS = [320, 360, 412] as const;
export const FONT_SCALES = [1, 1.3, 2] as const;
export const PHONES = WIDTHS.flatMap((width) => FONT_SCALES.map((fontScale) => ({ width, fontScale })));

export interface Phone {
  width: number;
  fontScale: number;
}

type Style = ViewStyle & TextStyle;
type Json = { type: string; props: Record<string, unknown>; children: (Json | string)[] | null };

export interface Box {
  /** A text's words, a control's name, or the element's type. */
  name: string;
  kind: 'text' | 'control' | 'icon' | 'view';
  testID?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** A text: its lines, whether the end was cut off ("…"), and a word that had to be cut in two. */
  lines?: string[];
  cutOff?: boolean;
  cutWord?: string;
  /** The extra area that answers taps, all round. */
  slop: { top: number; bottom: number; left: number; right: number };
  /** Inside a row that scrolls sideways: it may run past the screen's edge. */
  scrollsSideways: boolean;
  /** What scrolls it: it slides under what stands still, and that is no overlap. */
  scroller: Box | null;
  /** The layer it is drawn on. */
  layer: Layer;
  /** Painted (a background or a border): what is inside must stay inside. */
  painted: boolean;
  border: number;
  parent: Box | null;
}

/** What an absolute position lifts off the page: a badge, a heart, or a cover over all of it (a dialog, a sheet). */
interface Layer {
  below: Layer | null;
  covers: boolean;
}

let engine: Promise<Yoga> | null = null;
function yoga(): Promise<Yoga> {
  // The engine's file asks for its own address (import.meta.url), which Jest doesn't give it.
  const holder = globalThis as { __ExpoImportMetaRegistry?: { url: string } };
  holder.__ExpoImportMetaRegistry ??= { url: 'file:///yoga' };
  engine ??= jest.requireActual<typeof import('yoga-layout/load')>('yoga-layout/load').loadYoga();
  return engine;
}

const flat = (style: unknown): Style => (StyleSheet.flatten(style as Style) ?? {}) as Style;
const CONTROLS = new Set(['button', 'link', 'tab', 'radio', 'checkbox', 'switch', 'search', 'menuitem']);
const HEIGHT = 780;

interface Span {
  text: string;
  family: string;
  size: number;
  lineHeight: number;
  spacing: number;
}

/** A text and the texts inside it, one after the other, each with its own size. */
function spansOf(node: Json, fontScale: number, inherited: Style = {}, cap = Infinity): Span[] {
  const style = { ...inherited, ...flat(node.props.style) };
  const limit = typeof node.props.maxFontSizeMultiplier === 'number' ? node.props.maxFontSizeMultiplier : cap;
  const scale = node.props.allowFontScaling === false ? 1 : Math.min(fontScale, limit);
  const size = (style.fontSize ?? 14) * scale;
  const family = style.fontFamily ?? '';
  return (node.children ?? []).flatMap((child) => {
    if (typeof child !== 'string') return child.type === 'Text' ? spansOf(child, fontScale, style, limit) : [];
    const text = style.textTransform === 'uppercase' ? child.toUpperCase() : child;
    const lineHeight = style.lineHeight ? style.lineHeight * scale : naturalLineHeight(family, size);
    return [{ text, family, size, lineHeight, spacing: (style.letterSpacing ?? 0) * scale }];
  });
}

const wordsOf = (spans: Span[]) => spans.map((span) => span.text).join('');

interface Paragraph {
  width: number;
  height: number;
  lines: string[];
  cutOff: boolean;
  cutWord?: string;
}

/** A word with the space, dash or zero-width space after it, or a line break. */
interface Piece {
  text: string;
  span: Span;
  width: number;
  /** Its width at the end of a line, where the space doesn't count. */
  seen: number;
}

function piecesOf(spans: Span[]): Piece[] {
  return spans.flatMap((span) =>
    (span.text.match(/\n|[^\n \-–\u200B]*[ \-–\u200B]|[^\n \-–\u200B]+/g) ?? []).map((text) => {
      const seen = textWidth(text.trimEnd(), span.family, span.size, span.spacing);
      return { text, span, seen, width: text === '\n' ? 0 : textWidth(text, span.family, span.size, span.spacing) };
    }),
  );
}

/** Breaks a text into lines as the phone does: after a space (a zero-width one too) or a dash, never at a no-break space. */
function paragraph(pieces: Piece[], maxWidth: number, maxLines: number): Paragraph {
  const lines: { text: string; width: number; seen: number }[] = [{ text: '', width: 0, seen: 0 }];
  const start = () => lines[lines.push({ text: '', width: 0, seen: 0 }) - 1];
  let line = lines[0];
  let cutWord: string | undefined;
  let lineHeight = 0;
  for (const { text, span, width, seen } of pieces) {
    lineHeight = Math.max(lineHeight, span.lineHeight);
    if (text === '\n') {
      line = start();
      continue;
    }
    if (line.text !== '' && line.width + seen > maxWidth + 0.01) line = start();
    if (seen <= maxWidth + 0.01) {
      line.seen = line.width + seen;
      line.text += text;
      line.width += width;
      continue;
    }
    cutWord ??= text.trim();
    for (const letter of text) {
      const own = textWidth(letter, span.family, span.size, span.spacing);
      if (line.text !== '' && line.width + own > maxWidth + 0.01) line = start();
      line.text += letter;
      line.width += own;
      line.seen = line.width;
    }
  }
  const shown = lines.slice(0, maxLines);
  const widest = Math.max(0, ...shown.map((entry) => entry.seen));
  return {
    width: Math.min(widest, maxWidth),
    height: shown.length * lineHeight,
    lines: shown.map((entry) => entry.text),
    cutOff: lines.length > maxLines,
    cutWord,
  };
}

function applyStyle(Y: Yoga, node: YogaNode, style: Style): void {
  const set = <T>(value: T | undefined | null, apply: (value: T) => void) => {
    if (value !== undefined && value !== null) apply(value);
  };
  const align = {
    auto: Y.ALIGN_AUTO,
    'flex-start': Y.ALIGN_FLEX_START,
    center: Y.ALIGN_CENTER,
    'flex-end': Y.ALIGN_FLEX_END,
    stretch: Y.ALIGN_STRETCH,
    baseline: Y.ALIGN_BASELINE,
    'space-between': Y.ALIGN_SPACE_BETWEEN,
    'space-around': Y.ALIGN_SPACE_AROUND,
    'space-evenly': Y.ALIGN_SPACE_EVENLY,
  };
  const justify = {
    'flex-start': Y.JUSTIFY_FLEX_START,
    center: Y.JUSTIFY_CENTER,
    'flex-end': Y.JUSTIFY_FLEX_END,
    'space-between': Y.JUSTIFY_SPACE_BETWEEN,
    'space-around': Y.JUSTIFY_SPACE_AROUND,
    'space-evenly': Y.JUSTIFY_SPACE_EVENLY,
  };
  const direction = {
    row: Y.FLEX_DIRECTION_ROW,
    column: Y.FLEX_DIRECTION_COLUMN,
    'row-reverse': Y.FLEX_DIRECTION_ROW_REVERSE,
    'column-reverse': Y.FLEX_DIRECTION_COLUMN_REVERSE,
  };
  const wrap = { wrap: Y.WRAP_WRAP, nowrap: Y.WRAP_NO_WRAP, 'wrap-reverse': Y.WRAP_WRAP_REVERSE };
  set(style.flexDirection, (value) => node.setFlexDirection(direction[value]));
  set(style.flexWrap, (value) => node.setFlexWrap(wrap[value]));
  set(style.alignItems, (value) => node.setAlignItems(align[value]));
  set(style.alignSelf, (value) => node.setAlignSelf(align[value]));
  set(style.alignContent, (value) => node.setAlignContent(align[value]));
  set(style.justifyContent, (value) => node.setJustifyContent(justify[value]));
  set(style.flex, (value) => node.setFlex(Number(value)));
  set(style.flexGrow, (value) => node.setFlexGrow(value));
  set(style.flexShrink, (value) => node.setFlexShrink(value));
  set(style.flexBasis, (value) => node.setFlexBasis(value as number));
  set(style.width, (value) => node.setWidth(value as number));
  set(style.height, (value) => node.setHeight(value as number));
  set(style.minWidth, (value) => node.setMinWidth(value as number));
  set(style.minHeight, (value) => node.setMinHeight(value as number));
  set(style.maxWidth, (value) => node.setMaxWidth(value as number));
  set(style.maxHeight, (value) => node.setMaxHeight(value as number));
  set(style.aspectRatio, (value) => node.setAspectRatio(Number(value)));
  set(style.gap, (value) => node.setGap(Y.GUTTER_ALL, value as number));
  set(style.rowGap, (value) => node.setGap(Y.GUTTER_ROW, value as number));
  set(style.columnGap, (value) => node.setGap(Y.GUTTER_COLUMN, value as number));
  if (style.position === 'absolute') node.setPositionType(Y.POSITION_TYPE_ABSOLUTE);
  if (style.display === 'none') node.setDisplay(Y.DISPLAY_NONE);
  if (style.overflow === 'hidden') node.setOverflow(Y.OVERFLOW_HIDDEN);
  const edges = [
    ['', Y.EDGE_ALL],
    ['Horizontal', Y.EDGE_HORIZONTAL],
    ['Vertical', Y.EDGE_VERTICAL],
    ['Top', Y.EDGE_TOP],
    ['Bottom', Y.EDGE_BOTTOM],
    ['Left', Y.EDGE_LEFT],
    ['Right', Y.EDGE_RIGHT],
  ] as const;
  const values = style as Record<string, number | undefined>;
  for (const [edge, id] of edges) {
    set(values[`margin${edge}`], (value) => node.setMargin(id, value));
    set(values[`padding${edge}`], (value) => node.setPadding(id, value));
    set(values[`border${edge}Width`], (value) => node.setBorder(id, value));
    if (edge && !edge.endsWith('l')) set(values[edge.toLowerCase()], (value) => node.setPosition(id, value));
  }
}

const slopOf = (slop: unknown): Box['slop'] => {
  if (typeof slop === 'number') return { top: slop, bottom: slop, left: slop, right: slop };
  return { top: 0, bottom: 0, left: 0, right: 0, ...(slop as Partial<Box['slop']> | null) };
};

/** Puts the app on this phone: what `useWindowDimensions` answers, before a screen is rendered or while it shows. */
export async function setPhone({ width, fontScale }: Phone): Promise<void> {
  const window = { width, height: HEIGHT, scale: 2.625, fontScale };
  await act(async () => Dimensions.set({ window, screen: window }));
}

/** A cell of a virtualised list (FlashList) stands where the phone's own measurements put it, which a test
 *  doesn't have: what is in it is checked on its own. */
const isListCell = (style: Style) => style.position === 'absolute' && 'minHeight' in style && 'maxWidth' in style && 'left' in style;

/** Every element of the rendered screen with its place, in dp. */
export async function layoutOf({ width, fontScale }: Phone): Promise<Box[]> {
  const Y = await yoga();
  const config = Y.Config.create();
  // As React Native sets it up: its layout conformance is "compatibility", and a phone has about 2.6 pixels a dp.
  config.setErrata(Y.ERRATA_ALL);
  config.setPointScaleFactor(2.625);
  // Read once Yoga is done: each element's place (parents first), then each text's lines.
  const places: (() => void)[] = [];
  const texts: (() => void)[] = [];
  const boxes: Box[] = [];

  const add = (
    json: Json,
    parentNode: YogaNode,
    parent: Box | null,
    contentStyle: Style | null,
    sideways: boolean,
    scroller: Box | null,
    under: Layer,
  ): void => {
    const { type, props } = json;
    let style = flat(props.style);
    if (isListCell(style)) return;
    const isScroll = /ScrollView$/.test(type);
    // ScrollView's own styles, which its stand-in leaves out; what it holds takes contentContainerStyle.
    if (isScroll) style = { flexGrow: 1, flexShrink: 1, flexDirection: props.horizontal ? 'row' : 'column', ...style };
    if (type === 'Modal' || type === 'RCTModalHostView') style = { position: 'absolute', top: 0, left: 0, width, height: HEIGHT };
    if (contentStyle) style = { ...style, ...contentStyle };
    const covers = style.position === 'absolute' && style.left === 0 && style.right === 0 && style.top === 0 && style.bottom === 0;
    const layer: Layer = style.position === 'absolute' ? { below: under, covers: covers || type === 'Modal' || type === 'RCTModalHostView' } : under;
    const node = Y.Node.createWithConfig(config);
    applyStyle(Y, node, style);
    if (isScroll) node.setOverflow(Y.OVERFLOW_SCROLL);
    parentNode.insertChild(node, parentNode.getChildCount());

    const role = String(props.accessibilityRole ?? props.role ?? '');
    const spans = type === 'Text' ? spansOf(json, fontScale) : [];
    const words = wordsOf(spans).replaceAll('\u200B', '').trim();
    const isIcon = type === 'RNSVGSvgView';
    const control = CONTROLS.has(role);
    const box: Box = {
      name: words || String(props.accessibilityLabel ?? props.testID ?? type),
      kind: words ? 'text' : control ? 'control' : isIcon ? 'icon' : 'view',
      testID: props.testID as string | undefined,
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      slop: slopOf(props.hitSlop),
      scrollsSideways: sideways,
      scroller,
      layer,
      painted: (style.backgroundColor !== undefined && style.backgroundColor !== 'transparent') || Boolean(style.borderWidth),
      border: typeof style.borderWidth === 'number' ? style.borderWidth : 0,
      parent,
    };
    boxes.push(box);
    // A text that is itself a link or a button is both: its words, and something to tap.
    const tap: Box | null = words && control ? { ...box, kind: 'control', painted: false } : null;
    if (tap) boxes.push(tap);

    places.push(() => {
      box.x = (parent?.x ?? 0) + node.getComputedLeft();
      box.y = (parent?.y ?? 0) + node.getComputedTop();
      box.width = node.getComputedWidth();
      box.height = node.getComputedHeight();
      if (tap) Object.assign(tap, { x: box.x, y: box.y, width: box.width, height: box.height });
    });

    const maxLines = Number(props.numberOfLines) || Infinity;
    if (type === 'Text' || type === 'TextInput') {
      const shown = type === 'Text' ? spans : spansOf({ type, props, children: [String(props.value || props.placeholder || ' ')] }, fontScale);
      const pieces = piecesOf(shown);
      const measure = (available: number, mode: number) => paragraph(pieces, mode === Y.MEASURE_MODE_UNDEFINED ? Infinity : available, maxLines);
      node.setMeasureFunc((available, mode) => {
        const { width: needed, height } = measure(available, mode);
        return { width: mode === Y.MEASURE_MODE_EXACTLY ? available : needed, height };
      });
      if (type === 'Text' && words) {
        texts.push(() => {
          const inner = box.width - node.getComputedPadding(Y.EDGE_LEFT) - node.getComputedPadding(Y.EDGE_RIGHT) - 2 * box.border;
          // Yoga rounds to whole pixels: a line that fits to within half a dp fits.
          const { lines, cutOff, cutWord } = paragraph(pieces, inner + 0.5, maxLines);
          Object.assign(box, { lines, cutOff, cutWord });
        });
      }
    } else {
      const inside = isScroll ? { ...(props.horizontal ? { flexDirection: 'row' } : {}), ...flat(props.contentContainerStyle) } : null;
      for (const child of json.children ?? []) {
        if (typeof child !== 'string')
          add(child, node, box, inside as Style | null, sideways || Boolean(isScroll && props.horizontal), isScroll ? box : scroller, layer);
      }
    }
  };

  const tree = screen.toJSON() as unknown as Json | Json[] | null;
  const root = Y.Node.createWithConfig(config);
  root.setWidth(width);
  root.setHeight(HEIGHT);
  for (const json of Array.isArray(tree) ? tree : tree ? [tree] : []) add(json, root, null, null, false, null, { below: null, covers: false });
  root.calculateLayout(width, undefined, Y.DIRECTION_LTR);
  for (const read of [...places, ...texts]) read();
  root.freeRecursive();
  return boxes;
}

const right = (box: Box) => box.x + box.width;
const bottom = (box: Box) => box.y + box.height;
/** Half a dp of rounding is no overlap. */
const NEAR = 1;

function overlap(a: Box, b: Box): boolean {
  return Math.min(right(a), right(b)) - Math.max(a.x, b.x) > NEAR && Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y) > NEAR;
}

/** On the same layer, or both lifted off the same one (a tag and a heart on a picture). */
function besideEachOther(a: Box, b: Box): boolean {
  if (a.scroller !== b.scroller) return false;
  return a.layer === b.layer || (a.layer.below !== null && a.layer.below === b.layer.below && !a.layer.covers && !b.layer.covers);
}

function within(box: Box, ancestor: Box): boolean {
  for (let parent = box.parent; parent; parent = parent.parent) if (parent === ancestor) return true;
  return false;
}

/** The smallest a control may be, with the area around it that also answers taps (44 dp; the app aims at 48). */
const SMALLEST_TARGET = 44;

/**
 * What a person would see go wrong on this phone, one line each: a text past the screen's edge or its
 * card's, cut off, with a word cut in two, or over another text or icon; a control too small to tap.
 * `mayCutOff`: texts that end in "…" on purpose.
 */
export async function layoutProblems(phone: Phone, mayCutOff?: RegExp): Promise<string[]> {
  const boxes = (await layoutOf(phone)).filter((box) => box.width > 0 || box.height > 0);
  const problems: string[] = [];
  const say = (box: Box, what: string) => problems.push(`"${box.name.slice(0, 48)}" ${what}`);
  const drawn = boxes.filter((box) => box.kind === 'text' || box.kind === 'icon');
  for (const box of drawn) {
    if (!box.scrollsSideways && (box.x < -NEAR || right(box) > phone.width + NEAR)) say(box, 'runs past the screen’s edge');
    let card: Box | null = box.parent;
    while (card && !card.painted && card !== box.scroller) card = card.parent;
    if (card && !card.painted) card = null;
    if (card) {
      if (box.x < card.x - NEAR || right(box) > right(card) + NEAR) say(box, `runs past the side of its ${card.kind === 'control' ? 'button' : 'card'}`);
      if (box.y < card.y - NEAR || bottom(box) > bottom(card) + NEAR)
        say(box, `runs past the top or bottom of its ${card.kind === 'control' ? 'button' : 'card'}`);
    }
    // An email address can be one word wider than the phone.
    if (box.cutWord && !box.name.includes('@')) say(box, `has a word cut in two: ${box.cutWord}`);
    if (box.cutOff && !mayCutOff?.test(box.name)) say(box, 'is cut off');
  }
  drawn.forEach((box, index) => {
    for (const other of drawn.slice(index + 1))
      if (besideEachOther(box, other) && overlap(box, other) && !within(box, other) && !within(other, box)) say(box, `lies over "${other.name.slice(0, 48)}"`);
  });
  for (const box of boxes.filter((entry) => entry.kind === 'control')) {
    const height = box.height + box.slop.top + box.slop.bottom;
    const width = box.width + box.slop.left + box.slop.right;
    if (height < SMALLEST_TARGET - 0.5 || width < SMALLEST_TARGET - 0.5) say(box, `is too small to tap: ${Math.round(width)} × ${Math.round(height)}`);
  }
  return [...new Set(problems)];
}

/** `layoutProblems` of what is on the screen now, on each of the nine phones that has any: {} when all is well. */
export async function problemsOnPhones(mayCutOff?: RegExp): Promise<Record<string, string[]>> {
  const found: Record<string, string[]> = {};
  for (const phone of PHONES) {
    await setPhone(phone);
    const problems = await layoutProblems(phone, mayCutOff);
    if (problems.length > 0) found[`${phone.width} dp, text × ${phone.fontScale}`] = problems;
  }
  return found;
}
