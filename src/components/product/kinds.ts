// Ported from bdh components/ink/kinds.ts at d0cd952: a product's or category's "kind", its pale tint
// and its drawing (the website's no-picture placeholder and the category tiles). Same rules, the app's
// icons and token colours.
import type { ComponentType } from 'react';

import { ClipboardIcon, EraserIcon, FolderIcon, MarkerIcon, PaletteIcon, PaperIcon, PenIcon, type IconProps } from '@/components/ink/icons';
import { colors } from '@/theme/tokens';

export interface Kind {
  /** The pale well or chip background. */
  tint: string;
  /** The drawing's stroke. */
  ink: string;
  icon: ComponentType<IconProps>;
}

// The six cool category tints of DESIGN.md §2, each with its mockup glyph.
const PEN: Kind = { tint: colors.tintBlue, ink: colors.tintBlueInk, icon: PenIcon };
const MARKER: Kind = { ...PEN, icon: MarkerIcon };
const PAPER: Kind = { tint: colors.tintSky, ink: colors.tintSkyInk, icon: PaperIcon };
const ERASER: Kind = { tint: colors.tintTeal, ink: colors.tintTealInk, icon: EraserIcon };
const FILE: Kind = { tint: colors.tintGreen, ink: colors.tintGreenInk, icon: FolderIcon };
const ART: Kind = { tint: colors.tintViolet, ink: colors.tintVioletInk, icon: PaletteIcon };
const OFFICE: Kind = { tint: colors.tintStone, ink: colors.tintStoneInk, icon: ClipboardIcon };

const CYCLE = [PEN, PAPER, ERASER, FILE, ART, OFFICE];

// First match wins, so the more specific words come first ("sharpener" contains "pen",
// "Colored Paper" is paper, not art).
const RULES: [RegExp, Kind][] = [
  [/marker|highlighter/i, MARKER],
  [/eraser|sharpener|rubber/i, ERASER],
  [/\bpens?\b|pencil|ball ?point|stationery|قلم/i, PEN],
  [/\bfiles?\b|folder|binder/i, FILE],
  [/paper|\bcards?\b|notebook|\bpads?\b|register/i, PAPER],
  [/\bart\b|craft|colou?rs?\b|paint|clay|brush|crayon|sketch/i, ART],
  [/office|whiteboard|stapler|glue|tape|geometry|ruler|general/i, OFFICE],
];

function match(text: string | null | undefined): Kind | undefined {
  return RULES.find(([pattern]) => pattern.test(text ?? ''))?.[1];
}

/** Tint and icon for a category, by keyword; unknown names cycle through the palette. */
export function kindFor(name: string | null | undefined, fallbackIndex = 0): Kind {
  return match(name) ?? CYCLE[Math.abs(fallbackIndex) % CYCLE.length];
}

/** A product's kind: its own name first, then its category's. */
export function productKind(name: string, category: string | null | undefined, fallbackIndex = 0): Kind {
  return match(name) ?? kindFor(category, fallbackIndex);
}
