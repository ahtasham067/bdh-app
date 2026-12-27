// The accessibility audit (NON_FUNCTIONAL "Accessibility", TEST_PLAN "Accessibility"): every control a
// screen reader can reach has a name and a role, and a touch target of at least 48 × 48 (Android's
// 48 dp, which also covers iOS's 44 pt: the same code draws both). The target is the control's own
// height and width (or minimum) plus its hitSlop; a control without a height of its own is reported,
// since 200% text could shrink nothing but a fixed height is needed to promise the minimum.
import { isHiddenFromAccessibility, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { MIN_TARGET } from '@/components/ui/target';

type Instance = NonNullable<typeof screen.root>;

const SWITCHES = new Set(['RCTSwitch', 'AndroidSwitch']);

function isControl(node: Instance): boolean {
  if (typeof node.type !== 'string') return false;
  if (SWITCHES.has(node.type)) return true;
  if (node.type === 'Text') return typeof node.props.onPress === 'function';
  // A Pressable's host view: it answers taps (onClick) and is focusable.
  return typeof node.props.onClick === 'function' && node.props.accessible !== false;
}

function textOf(node: Instance | string): string {
  if (typeof node === 'string') return node;
  return node.children.map(textOf).join('');
}

function nameOf(node: Instance): string {
  const label = node.props.accessibilityLabel ?? node.props['aria-label'];
  if (typeof label === 'string' && label.trim()) return label.trim();
  return textOf(node).trim();
}

type Slop = number | { top?: number; bottom?: number; left?: number; right?: number } | null | undefined;

function slopOf(hitSlop: Slop): { vertical: number; horizontal: number } {
  if (typeof hitSlop === 'number') return { vertical: hitSlop * 2, horizontal: hitSlop * 2 };
  if (!hitSlop) return { vertical: 0, horizontal: 0 };
  return { vertical: (hitSlop.top ?? 0) + (hitSlop.bottom ?? 0), horizontal: (hitSlop.left ?? 0) + (hitSlop.right ?? 0) };
}

function sizeOf(value: unknown): number | null {
  return typeof value === 'number' ? value : null;
}

/**
 * The nearest accessible ancestor that isn't a Text (a View or a Pressable), by its name: VoiceOver
 * reads an accessible element as one and can't reach a control inside it. Links and buttons inside a
 * Text are elements of their own, so the walk goes on past a Text to what holds it.
 */
function accessibleAncestor(node: Instance): string | null {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (typeof parent.type !== 'string' || parent.type === 'Text') continue;
    if (parent.props.accessible === true) return nameOf(parent) || `<${parent.type}>`;
  }
  return null;
}

/** A switch's own size: the platform's (Android 48 dp tall with its touch area, iOS 51 × 31 pt, inside a 48 row). */
function isSwitch(node: Instance): boolean {
  return SWITCHES.has(String(node.type));
}

/**
 * What is wrong with the screen's controls, one line each ("Save to wishlist: target 44 × 44"). Empty
 * when every control a screen reader reaches has a name, a role and a target of at least 48 × 48.
 */
export function a11yProblems(root: Instance | null = screen.root): string[] {
  if (!root) return [];
  const problems: string[] = [];
  for (const node of root.queryAll(isControl)) {
    if (isHiddenFromAccessibility(node)) continue;
    const name = nameOf(node);
    const who = name || `<${String(node.type)} without a name>`;
    if (!name) problems.push(`${who}: no accessible name`);
    const role = node.props.accessibilityRole ?? node.props.role;
    if (!role && !isSwitch(node)) problems.push(`${who}: no role`);
    const cover = accessibleAncestor(node);
    if (cover) problems.push(`${who}: inside an accessible element (${cover}), which VoiceOver can’t see into`);
    // Switches have the platform's own size; a link inside a sentence takes the line's height (WCAG 2.2's
    // inline exception).
    if (isSwitch(node) || node.type === 'Text') continue;
    const style = StyleSheet.flatten(node.props.style) ?? {};
    const slop = slopOf(node.props.hitSlop as Slop);
    const height = sizeOf(style.height) ?? sizeOf(style.minHeight);
    const width = sizeOf(style.width) ?? sizeOf(style.minWidth);
    if (height === null) problems.push(`${who}: no height or minHeight (target unknown)`);
    else if (height + slop.vertical < MIN_TARGET) problems.push(`${who}: target ${height + slop.vertical} tall`);
    if (width !== null && width + slop.horizontal < MIN_TARGET) problems.push(`${who}: target ${width + slop.horizontal} wide`);
  }
  return problems;
}

/** The audit of whatever the test rendered; nothing when it rendered nothing (logic tests). */
export function renderedA11yProblems(): string[] {
  let root: Instance | null;
  try {
    root = screen.root;
  } catch {
    // RNTL: "`render` function has not been called".
    return [];
  }
  return a11yProblems(root);
}
