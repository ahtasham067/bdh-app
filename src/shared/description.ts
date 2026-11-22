// Vendored from bdh lib/description.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// A product description as the product page shows it: plain text, typed in the product form or in
// the Excel file, where lines that start with a bullet ("• Blue ink", "- Blue ink") or a number
// ("1. Blue ink") are list items and other lines are paragraphs. Nothing is ever read as HTML: the
// blocks are rendered as text, so characters like < and > show as typed.

export type DescriptionBlock = { kind: 'paragraph'; lines: string[] } | { kind: 'list'; ordered: boolean; items: string[] };

/** A bullet at the start of a line: a bullet sign (a space after it optional), or -, * or + before a space (or alone). */
const LEADING_BULLET = /^(?:[•●▪◦‣■□►▸➤✓✔–—]|[-*+](?=\s|$))\s*/u;
/** "1. Blue ink" or "1) Blue ink" (a space after the dot, so "2.5 mm tip" stays text). */
const NUMBERED = /^\d{1,3}[.)]\s+/;
/** Bullet signs that also separate items written on one line ("• Blue ink • Smooth writing"). */
const INLINE_BULLET = /[•●▪◦]/gu;

/** Line breaks as \n, including the `_x000D_` Excel writes for a carriage return. */
export function normalizeLineBreaks(text: string): string {
  return text.replace(/_x000D_/gi, '').replace(/\r\n?/g, '\n');
}

export function descriptionBlocks(text: string | null | undefined): DescriptionBlock[] {
  const blocks: DescriptionBlock[] = [];
  let paragraph: string[] | null = null;
  let list: { ordered: boolean; items: string[] } | null = null;
  const endParagraph = () => {
    if (paragraph) blocks.push({ kind: 'paragraph', lines: paragraph });
    paragraph = null;
  };
  const endList = () => {
    if (list) blocks.push({ kind: 'list', ...list });
    list = null;
  };
  const addLine = (line: string) => {
    endList();
    (paragraph ??= []).push(line);
  };
  const addItem = (ordered: boolean, item: string) => {
    if (!item) return;
    endParagraph();
    if (list && list.ordered !== ordered) endList();
    (list ??= { ordered, items: [] }).items.push(item);
  };

  for (const raw of normalizeLineBreaks(text ?? '').split('\n')) {
    const line = raw.trim();
    // A blank line ends a paragraph or a list (several count as one).
    if (!line) {
      endParagraph();
      endList();
      continue;
    }
    // Several items on one line: each gets its own; text before the first bullet is a paragraph.
    if ((line.match(INLINE_BULLET) ?? []).length >= 2) {
      const [intro, ...items] = line.split(INLINE_BULLET).map((part) => part.trim());
      if (intro) addLine(intro);
      for (const item of items) addItem(false, item);
      continue;
    }
    const bullet = LEADING_BULLET.exec(line);
    if (bullet) {
      addItem(false, line.slice(bullet[0].length).trim());
      continue;
    }
    const numbered = NUMBERED.exec(line);
    if (numbered) {
      addItem(true, line.slice(numbered[0].length).trim());
      continue;
    }
    addLine(line);
  }
  endParagraph();
  endList();
  return blocks;
}

/** The description on one line, for product cards: items and paragraphs joined by " · ", without bullet signs. */
export function descriptionSummary(text: string | null | undefined): string {
  return descriptionBlocks(text)
    .flatMap((block) => (block.kind === 'paragraph' ? [block.lines.join(' ')] : block.items))
    .join(' · ');
}
