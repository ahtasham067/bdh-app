// Vendored from bdh lib/__tests__/order-instructions.test.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { cleanOrderInstructions, instructionsLength, MAX_ORDER_INSTRUCTIONS, ORDER_INSTRUCTIONS_MESSAGES, parseOrderInstructions } from '../order-instructions';

test('no instructions, or only spaces, are none', () => {
  for (const value of [undefined, null, '', '   ', '\n\t \r\n']) expect(parseOrderInstructions(value)).toEqual({ instructions: null, error: null });
});

test('kept as typed: trimmed, line breaks as \\n', () => {
  expect(cleanOrderInstructions('  Call before coming.\r\nGate 2\r ')).toBe('Call before coming.\nGate 2');
  expect(parseOrderInstructions('Leave it with the guard')).toEqual({ instructions: 'Leave it with the guard', error: null });
});

test('control and invisible characters are removed (they could hide or reorder text)', () => {
  expect(cleanOrderInstructions('Ring\u0000 the\u0007 bell​')).toBe('Ring the bell');
  expect(cleanOrderInstructions('‮evil‬ text﻿')).toBe('evil text');
  expect(cleanOrderInstructions('Urdu: براہ کرم فون کریں\tok')).toBe('Urdu: براہ کرم فون کریں\tok');
});

test('HTML is kept as plain text: it is only ever shown as text', () => {
  expect(parseOrderInstructions('<script>alert(1)</script> & "quotes"')).toEqual({ instructions: '<script>alert(1)</script> & "quotes"', error: null });
});

test('at most 500 characters, counted as Postgres counts them', () => {
  expect(parseOrderInstructions('a'.repeat(MAX_ORDER_INSTRUCTIONS)).error).toBeNull();
  expect(parseOrderInstructions(`  ${'a'.repeat(MAX_ORDER_INSTRUCTIONS)}  `).error).toBeNull();
  expect(parseOrderInstructions('a'.repeat(MAX_ORDER_INSTRUCTIONS + 1))).toEqual({ instructions: null, error: ORDER_INSTRUCTIONS_MESSAGES.tooLong });
  expect(ORDER_INSTRUCTIONS_MESSAGES.tooLong).toBe('Order instructions can be at most 500 characters.');
  expect(instructionsLength('😀😀')).toBe(2);
  expect(parseOrderInstructions('😀'.repeat(MAX_ORDER_INSTRUCTIONS)).error).toBeNull();
});

test('anything but text is refused', () => {
  for (const value of [42, true, ['a'], { text: 'a' }]) {
    expect(parseOrderInstructions(value)).toEqual({ instructions: null, error: 'Order instructions must be text.' });
  }
});
