// Vendored from bdh lib/__tests__/description.test.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { descriptionBlocks, descriptionSummary, normalizeLineBreaks } from '../description';

describe('descriptionBlocks', () => {
  test('bullet lines become one list, without their bullet signs', () => {
    expect(descriptionBlocks('• Blue ink\n• Smooth writing\n• Suitable for school use\n• Available in multiple sizes')).toEqual([
      { kind: 'list', ordered: false, items: ['Blue ink', 'Smooth writing', 'Suitable for school use', 'Available in multiple sizes'] },
    ]);
  });

  test('every common bullet sign, with or without a space after it', () => {
    const text = ['- Dash', '* Star', '+ Plus', '●Round', '▪ Square', '– En dash', '✓ Tick'].join('\n');
    expect(descriptionBlocks(text)).toEqual([{ kind: 'list', ordered: false, items: ['Dash', 'Star', 'Plus', 'Round', 'Square', 'En dash', 'Tick'] }]);
  });

  test('numbered lines become a numbered list; a number that starts a sentence does not', () => {
    expect(descriptionBlocks('1. Open the box\n2) Fill the pen\n2.5 mm tip')).toEqual([
      { kind: 'list', ordered: true, items: ['Open the box', 'Fill the pen'] },
      { kind: 'paragraph', lines: ['2.5 mm tip'] },
    ]);
  });

  test('bullets written on one line are split into items', () => {
    expect(descriptionBlocks('Features: • Blue ink • Smooth writing • 0.7 mm')).toEqual([
      { kind: 'paragraph', lines: ['Features:'] },
      { kind: 'list', ordered: false, items: ['Blue ink', 'Smooth writing', '0.7 mm'] },
    ]);
    expect(descriptionBlocks('• Blue ink • Smooth writing')).toEqual([{ kind: 'list', ordered: false, items: ['Blue ink', 'Smooth writing'] }]);
  });

  test('paragraphs keep their line breaks; blank lines separate them and end a list', () => {
    expect(descriptionBlocks('A smooth gel pen.\nWrites for 2 km.\n\n\n- Blue\n- Black\n\nMade in Pakistan.')).toEqual([
      { kind: 'paragraph', lines: ['A smooth gel pen.', 'Writes for 2 km.'] },
      { kind: 'list', ordered: false, items: ['Blue', 'Black'] },
      { kind: 'paragraph', lines: ['Made in Pakistan.'] },
    ]);
  });

  test('a paragraph right after a list starts a new block; bullets with no text are dropped', () => {
    expect(descriptionBlocks('• Blue\n•\n- \nGreat for school')).toEqual([
      { kind: 'list', ordered: false, items: ['Blue'] },
      { kind: 'paragraph', lines: ['Great for school'] },
    ]);
  });

  test('Windows and Excel line breaks', () => {
    expect(normalizeLineBreaks('a\r\nb\rc_x000D_\nd')).toBe('a\nb\nc\nd');
    expect(descriptionBlocks('• Blue ink_x000D_\n• Black ink\r\n• Red ink')).toEqual([{ kind: 'list', ordered: false, items: ['Blue ink', 'Black ink', 'Red ink'] }]);
  });

  test('empty, missing and plain descriptions', () => {
    expect(descriptionBlocks('')).toEqual([]);
    expect(descriptionBlocks(null)).toEqual([]);
    expect(descriptionBlocks('  \n \n')).toEqual([]);
    expect(descriptionBlocks('Blue Ball Pen description')).toEqual([{ kind: 'paragraph', lines: ['Blue Ball Pen description'] }]);
  });

  test('markup and special characters stay text', () => {
    expect(descriptionBlocks('- <script>alert(1)</script>\n- 50% off & "free" cover — A4')).toEqual([
      { kind: 'list', ordered: false, items: ['<script>alert(1)</script>', '50% off & "free" cover — A4'] },
    ]);
  });
});

describe('descriptionSummary', () => {
  test('one line for cards, without bullet signs', () => {
    expect(descriptionSummary('A smooth pen.\n• Blue ink\n• Smooth writing')).toBe('A smooth pen. · Blue ink · Smooth writing');
    expect(descriptionSummary('Line one\nline two')).toBe('Line one line two');
    expect(descriptionSummary(null)).toBe('');
  });
});
