# Plan: cart and checkout as on the website (A4)

## Context

The parity audit (2026-12-13) found one correctness bug and several gaps between the app's cart and checkout and the website's (`main` `0edb15e`: `app/cart/client.tsx`, `app/checkout/client.tsx`, `lib/client/guest-details.ts`, `components/ink/order-instructions-field.tsx`). This change fixes the bug and closes the gaps. It changes no API call, no money and no delivery logic: the server still prices everything.

## Changes

**1. K6: a server error keeps the order's key (correctness).**

- **The bug.** After a 5xx, `CheckoutScreen.tsx` `send()` drops the attempt (`setAttempt(null)`). The next tap then makes a new `Idempotency-Key`. If the server created the order before it failed, that tap places a second one.
- **The rule.** docs/spec NON_FUNCTIONAL "Retry without duplicates": "The key is dropped once a 201 or a final 4xx arrives." A 5xx is not final.
- **What the server does with the key after a 5xx** (`app/api/orders/route.ts:128, 158`; `supabase/migrations/20261123000002_order_requests.sql`):
  - It calls `unsettled()`, not `release()`; `release()` runs only for a 4xx and the rate limit.
  - **If the order was made**, a retry with the same key gets a 201 with the order (`recovered`) at once. The SQL checks `order_id` before the lock.
  - **If no order was made**, a retry gets a 409 `idempotency_in_progress` for 60 s (`UNSETTLED_LOCK_SECONDS`). It is 15 min (`LOCK_SECONDS`) when the function died before its `catch` (a platform 502 or 504, or a timeout) or `unsettled()` failed. After that the key runs again.
  - `sendAttempt` reads that 409 as "unknown", so a Try again inside the window shows the same footer again.
  - Keeping the key is therefore safe, and no 5xx needs to be final. The fixed 500s (`orders.ts:70, 638`) answer only malformed bodies, which the app's typed body can't produce.
- **The change.** A 5xx is handled like an unknown result:
  - the attempt and its key are kept;
  - the top error shows the server's words (`userMessage`), as now;
  - the footer shows "We couldn't confirm your order. Check My orders before trying again.", with My orders (for a customer) and Try again, which sends the same attempt again.
- `placeOrder.ts` keeps its `failed` result. Only the screen's handling changes.
- **Edits while an attempt is held.** Try again sends the order as it was, and the form stays editable, so the footer says so under the message. A customer reads: "Try again sends your order as it was. To change it, check My orders first, then go back to your cart." A guest has no order list in the app and may already have an order, so a guest reads: "Try again sends your order as it was. It may already have been placed: to change it, call or WhatsApp us on {phone}." This was already the case after a lost answer; it now covers a 5xx too.
- **Try again starts clean.** The top message clears when Try again starts, so a 5xx's words don't stay over a later answer (a 409).
- **Intended:** Try again skips the app's own update, day-off and quote checks (its footer branch comes first). The server checks them all again. A closed day and a changed price come back as a 4xx, which drops the key.
- **Leaving.** Leaving checkout ends the attempt, as it does now for an unknown result.

**2. A guest's details remembered on the phone (website `lib/client/guest-details.ts`).**

- **New `src/checkout/guestDetails.ts`.** It has the website's shape (`{name, phone, email, address, city}`), the key `guestCheckout`, and three functions: `readGuestDetails`, `saveGuestDetails` and `forgetGuestDetails`.
- **Storage.** The values go in `expo-secure-store`, as personal data, not in MMKV. They use the session's options (`src/auth/session.ts` `OPTIONS`: `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`, as DATA_AND_SECURITY gives for the tokens), so they stay out of backups. A non-string field reads as `''`, and unreadable JSON reads as null, as on the website.
- **Errors.** A native error (iOS can refuse large values, about 2048 bytes: Expo SDK 58 SecureStore docs) means the details are not remembered this time. It is never shown to the customer.
- **When the details are saved.** After a guest's order is placed (201), for pickup and delivery alike, as the website does (`client.tsx:283`). The screen takes a copy of `{...form, city: city || form.city}` when it makes the attempt and keeps it with the attempt. It saves that copy, not the order body, which has no address or city for a pickup.
- **When they are read.** When checkout opens and the session is `signedOut` (not while it is still loading). The read is async, unlike the website's:
  - the details apply only if the form is still empty (`setForm(current => empty(current) ? saved : current)`), so a guest who has started typing keeps what they typed;
  - "Not you?" shows only when they were applied;
  - a read that comes back after Clear, or after the screen has gone, is dropped.
- **The city.** The saved city goes into `form.city`, as the website's. A city no longer on the list then shows the existing "isn't on our delivery list any more" hint, as on the website.
- **Logged in.** Nothing is read. A customer's own details fill in, as now. A screen a customer's details have filled never reads them, so a session that dies on checkout (a refresh that fails) keeps the customer's own details.
- **The card.** When details were filled in, the card adds " · Not you? Clear saved details" after "No account needed. Have one? Log in". It is a link that forgets the details and empties the form and the city.
- **Recorded difference.** On iOS, secure-store data can survive an uninstall (Expo docs: "not guaranteed"). The website's `localStorage` is per browser. "Clear saved details" covers both.
- **Spec.** Neither SCREENS_AND_FLOWS (Checkout) nor DATA_AND_SECURITY describes remembered guest details. This is a website-parity addition, recorded for the docs follow-up (A10): what is kept on the phone (name, phone, email, address, city), where (secure store), and how to clear it.

**3. Checkout's order summary and notes.**

- **Each line.** `lineTitle(line)` (from `@/cart/cart`) `× {quantity}`, plus " ({quantity × packSize} pieces)" for a pack. Under the line go the server's problems for it (`quote.lines[i].problems`, joined), as on the website. The app's picture stays (design).
- **Under the bill:**
  - "Minimum order: {amount} in items, before delivery" when the minimum is above 0;
  - "Cash on delivery available".
- **The minimum-order notice** ends with a "Back to your cart" link (nested link text). It opens the Cart tab.
- **"Review your cart"** shows under any list of item problems in the top error, as on the website (`client.tsx:562-571`). That includes the 422 "Your order could not be placed:" list, not only `CART_CHANGED`.

**4. Order instructions, as the website's field.**

- The label is "Order Instructions (Optional)", the placeholder "Any special instructions for your order?", and the counter "{count}/500 characters" (`instructionsLength`: code points).
- `maxLength` is `MAX_ORDER_INSTRUCTIONS`. React Native counts UTF-16 units, so emoji-heavy text stops a little before 500 code points. The existing too-long check stays as the guard.
- SCREENS_AND_FLOWS says only "at most 500 characters, with a counter", so this is no spec deviation.

**5. Cart lines.**

- **The product's name opens its page** (`/products/{product_id}`, as the website), as a link with a 48-point target (24 high plus 12 points of hitSlop above and below, so the line's layout doesn't grow). Cart lines carry no slug, so offline the product screen may not find its saved copy (which is kept by slug) and shows its "not saved" state. That is accepted.
- **Typed quantity** (the website's number input, "Quantity of {title}"):
  - The stepper's number becomes an editable field (`keyboardType="number-pad"`) when the stepper is given an input. Only the cart gives one; the product picker's stepper stays as it is.
  - **Draft:** the cart keeps what is typed per line (`draft: string | null`). The field shows `draft ?? String(quantity)`. Digits only: anything else is dropped as it is typed, so a pasted "-3" can't reach the rules.
  - **Commit:** the draft goes through the cart's own quantity rules (the stock limit and the bulk minimum, with their messages, as − and + use) on `onEndEditing`, and when the keyboard hides (Android's back closes it without a blur). Every commit and every − or + clears the draft, so the field never keeps a number the rules refused.
  - **Taps while typing:** the list keeps React Native's default `keyboardShouldPersistTaps`, so a tap on it while the keyboard is up only closes the keyboard (and applies the number). −, +, the bin and the links never act on a half-typed number.
  - **Proceed to checkout** is outside the list, so its tap goes through. With a number still being typed, it applies the number and stays on the cart: the rules may change the number and say why there. The next tap opens checkout.
  - A line removed from the cart takes its draft with it.
  - An empty entry becomes the line's minimum (the website's `parseInt(value) || least`).
  - **iOS:** the number pad has no return key. Dragging the list (`keyboardDismissMode="on-drag"`) or tapping outside the field (`keyboardShouldPersistTaps="handled"`) closes it. A "Done" bar was planned, but React Native 0.88 marks `InputAccessoryView` deprecated, so it is not used. The cart's list gets `automaticallyAdjustKeyboardInsets` (as AuthKit) so the keyboard doesn't cover the lower lines.
  - **Size:** the field is at least 48 × 48. The accessibility audit doesn't check text inputs, so a test checks it.
  - **Recorded difference:** the app applies the number when editing ends; the website applies it on every keystroke.
- **The cart's minimum notice** ends with " Delivery charges don't count toward it." (website `cart/client.tsx:282`).
- **"Checking prices and stock…"** shows under the bill while the cart's quote is loading (website `:326`).

**6. State.**

`docs/AUTOPILOT_STATE.md`: A3 is MERGED (#8 `cd2e29b`), and A4 is IN PROGRESS.

## Tests

- **K6:**
  - a 500, then Try again answered 409 `idempotency_in_progress`, then Try again answered with the recovered 201 (only `orderId`): one Idempotency-Key and one body across all three, then the confirmation;
  - a guest's 500 then recovered 201 with a token: the token is saved;
  - the footer (`UNCONFIRMED_MESSAGE`) and the "as it was" line;
  - the existing tests for refusals (4xx), which drop the key, stay.
- **Guest details:**
  - the module: read, save and forget; bad JSON; non-string fields; a native error swallowed;
  - the screen: saved after a guest's delivery order with the city, and after a pickup order (address and city kept from the form); filled in on the next checkout, with "Not you? Clear saved details"; clearing empties the form and storage;
  - typing before the read resolves keeps what was typed, and no "Not you?";
  - a saved city no longer on the list shows its hint;
  - a customer never sees them.
- **Summary:** pieces for a pack line; a line's problem shown under it; the minimum and cash-on-delivery lines; "Back to your cart"; "Review your cart" under the 422 list.
- **Instructions:** the label, the placeholder, the counter text and `maxLength`. The existing paste test still covers the too-long guard (paste is not limited by `maxLength` in the tests).
- **Cart:**
  - the name opens the product;
  - a typed quantity above the stock gives "Only N … available." and keeps the limit;
  - a bulk line under its minimum gives "Bulk orders start at …";
  - an empty entry becomes the minimum;
  - a typed number refused at the limit: the field shows the kept quantity, not the typed one;
  - non-digits are dropped;
  - Proceed with a pending entry applies it and stays, and the next tap opens checkout;
  - the keyboard hiding applies the entry;
  - a removed line's draft doesn't come back with the line;
  - the field and the name link are at least 48 high;
  - the minimum notice's sentence and "Checking prices and stock…";
  - the product picker's stepper is not editable.
- **Before done:** `npm run lint`, `format:check`, `typecheck`, `npm test`, `api:check`, `shared:check`, and `npm run e2e:api`.

## Review

The independent code review (4 should-fix, weak tests, 2 nits) is folded in: a draft outliving its line, a dead session swapping in a guest's details, Proceed leaving after the rules changed the number, − and + dropping a typed number, the K6 footer for guests, the top message on Try again, the name link's width, and tests that now fail without their fix.

The independent plan review (1 must-fix, 5 should-fix, 3 nits) is folded in: the server's real 5xx path (`unsettled()`, the 60 s and 15 min windows), edits while an attempt is held, the async read, what is saved for a pickup, the storage options and the spec gap, the typed quantity's commit, draft, size and digits, and the cart and checkout wording it found missing.

## Not in this change

- Online payment (PayFast): an intended difference.
- The checkout's "Back to cart" header link: the stack's back button does it.
