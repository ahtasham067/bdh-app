// Vendored from bdh lib/order-instructions.ts at e455423: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// A customer's instructions for an order ("call before coming"): optional plain text, at most 500
// characters (orders.instructions has the same check). Shared by the checkout, the admin's manual order
// form and the backend, which checks them again. They are only ever shown as text (React escapes
// them; the rider's WhatsApp message is URL-encoded), so characters like < and > are kept as typed.

export const MAX_ORDER_INSTRUCTIONS = 500;

export const ORDER_INSTRUCTIONS_MESSAGES = {
  notText: 'Order instructions must be text.',
  tooLong: `Order instructions can be at most ${MAX_ORDER_INSTRUCTIONS} characters.`,
} as const;

// Control characters other than tab and line feed, and invisible characters that change how text
// reads (zero-width spaces and joiners, direction marks and overrides, the byte order mark).
const INVISIBLE = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F​-‏‪-‮⁦-⁩﻿]/g;

/** Characters as Postgres counts them (code points, so an emoji is one). */
export const instructionsLength = (text: string) => Array.from(text).length;

/** Line breaks as \n, invisible characters removed, surrounding spaces trimmed; null when nothing is left. */
export function cleanOrderInstructions(text: string): string | null {
  const cleaned = text.replace(/\r\n?/g, '\n').replace(INVISIBLE, '').trim();
  return cleaned === '' ? null : cleaned;
}

/** The instructions sent with an order: none, cleaned text, or why they can't be saved. */
export function parseOrderInstructions(value: unknown): { instructions: string | null; error: string | null } {
  if (value === undefined || value === null) return { instructions: null, error: null };
  if (typeof value !== 'string') return { instructions: null, error: ORDER_INSTRUCTIONS_MESSAGES.notText };
  const instructions = cleanOrderInstructions(value);
  if (instructions !== null && instructionsLength(instructions) > MAX_ORDER_INSTRUCTIONS) {
    return { instructions: null, error: ORDER_INSTRUCTIONS_MESSAGES.tooLong };
  }
  return { instructions, error: null };
}
