// How wide a line of the app's text is, from Nunito's own files (the letter widths in their `hmtx`
// table), for the layout checks (src/test/layout.ts). Kerning is left out: it changes a line by about 1%.
import { readFileSync } from 'node:fs';
import path from 'node:path';

interface Metrics {
  /** The width of a character, in ems; a character the font doesn't have (₨) is drawn by another font. */
  advance: (code: number) => number;
  /** The height of a line without a `lineHeight`, in ems. */
  line: number;
}

const OTHER_FONT = 1.15;
const ZERO_WIDTH_SPACE = 0x200b;
const FOLDERS: Record<string, string> = {
  Nunito_500Medium: '500Medium',
  Nunito_600SemiBold: '600SemiBold',
  Nunito_700Bold: '700Bold',
  Nunito_800ExtraBold: '800ExtraBold',
  Nunito_900Black: '900Black',
};
const loaded = new Map<string, Metrics>();

function read(family: string): Metrics {
  const folder = path.dirname(require.resolve('@expo-google-fonts/nunito/package.json'));
  const file = readFileSync(path.join(folder, FOLDERS[family], `${family}.ttf`));
  const table = (tag: string): number => {
    for (let index = 0; index < file.readUInt16BE(4); index++) {
      const record = 12 + index * 16;
      if (file.toString('latin1', record, record + 4) === tag) return file.readUInt32BE(record + 8);
    }
    throw new Error(`${family}: no ${tag} table`);
  };
  const em = file.readUInt16BE(table('head') + 18);
  const hhea = table('hhea');
  const line = (file.readInt16BE(hhea + 4) - file.readInt16BE(hhea + 6) + file.readInt16BE(hhea + 8)) / em;
  const longMetrics = file.readUInt16BE(hhea + 34);
  const hmtx = table('hmtx');
  const cmap = table('cmap');
  // The Unicode table for the basic plane (format 4).
  let segments = 0;
  for (let index = 0; index < file.readUInt16BE(cmap + 2); index++) {
    const at = cmap + file.readUInt32BE(cmap + 4 + index * 8 + 4);
    if (file.readUInt16BE(at) === 4) segments = at;
  }
  const count = file.readUInt16BE(segments + 6) / 2;
  const glyph = (code: number): number => {
    for (let index = 0; index < count; index++) {
      if (file.readUInt16BE(segments + 14 + index * 2) < code) continue;
      const startAt = segments + 16 + (count + index) * 2;
      const start = file.readUInt16BE(startAt);
      if (start > code) return 0;
      const delta = file.readUInt16BE(startAt + count * 2);
      const rangeAt = startAt + count * 4;
      const range = file.readUInt16BE(rangeAt);
      if (range === 0) return (code + delta) & 0xffff;
      const found = file.readUInt16BE(rangeAt + range + (code - start) * 2);
      return found === 0 ? 0 : (found + delta) & 0xffff;
    }
    return 0;
  };
  const widths = new Map<number, number>();
  const advance = (code: number): number => {
    if (code === ZERO_WIDTH_SPACE) return 0;
    let width = widths.get(code);
    if (width === undefined) {
      const id = glyph(code);
      width = id === 0 ? OTHER_FONT : file.readUInt16BE(hmtx + Math.min(id, longMetrics - 1) * 4) / em;
      widths.set(code, width);
    }
    return width;
  };
  return { advance, line };
}

function metrics(family: string): Metrics {
  // Text without a family is the phone's own font: about as wide as Nunito's medium weight.
  const name = FOLDERS[family] ? family : 'Nunito_500Medium';
  let found = loaded.get(name);
  if (!found) loaded.set(name, (found = read(name)));
  return found;
}

const measured = new Map<string, number>();

/** The width of `text` on one line, in dp. */
export function textWidth(text: string, family: string, size: number, letterSpacing = 0): number {
  const key = `${family}|${text}`;
  let ems = measured.get(key);
  if (ems === undefined) {
    const { advance } = metrics(family);
    ems = 0;
    for (const character of text) ems += advance(character.codePointAt(0)!);
    measured.set(key, ems);
  }
  return ems * size + letterSpacing * [...text].length;
}

/** The height of a line of text that sets no `lineHeight`, in dp. */
export function naturalLineHeight(family: string, size: number): number {
  return metrics(family).line * size;
}
