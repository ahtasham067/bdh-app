# A13: online payment (PayFast) in the app

## Context

The website takes online payments through PayFast's hosted page: bank card or bank account, Easypaisa and JazzCash (its `docs/PAYMENTS.md`). The app paid cash on delivery only. This change gives the app the same choice, behind the same switch, and it stays off until the shop switches it on.

Three rules shape it:

- **The app talks only to the website's API.** It never calls PayFast and holds no PayFast key.
- **No card, bank or wallet detail touches the app.** The customer pays on PayFast's own page, in the phone's browser (`expo-web-browser`), not in a WebView.
- **The app never believes the browser.** Whatever closed it, only `POST /api/payments/status` says whether an order is paid.

## How a payment goes

```
Checkout ──POST /api/orders (paymentMethod payfast_*, Idempotency-Key)──▶ order held unpaid for 30 minutes
Payment screen
 ├─POST /api/payments/status { check: true } ──▶ may a payment be started?
 ├─POST /api/payments/start (Idempotency-Key of its own) ──▶ { reference, redirectUrl }
 ├─in-app browser: <website>/payment/open?s=… ──▶ PayFast's page ──▶ <website>/payment/app/<result>
 │                                                  the website checks PayFast's fields itself,
 │                                                  then opens bdh://payment/<orderId>
 └─POST /api/payments/status { check: true } ──▶ what the screen shows
```

- **The link** (`redirectUrl`) is a page of the website, good for 10 minutes. What it carries is encrypted. The app opens only that page of its own website: it takes the link's path and query and puts them on `EXPO_PUBLIC_SITE_URL`, so an answer that named any other address could not send the customer there.
- **The browser's result is a signal to look, nothing more.** On Android the call resolves as "dismissed" as soon as the app is in front again, even with PayFast's page still open behind it. So "dismissed" never means "cancelled".
- **`check: true`** makes the server ask PayFast about an attempt that is still open. A payment made just before the browser was closed, or before the app was killed, is found this way.

## What the screen shows

`/payment/<orderId>` is the app's own address (the website has no such page). From the server's answer only:

| Answer                                                           | Title                                        | What the customer can do                                |
| ---------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------- |
| `paid`                                                           | Payment received (tick)                      | View your order, Continue shopping                      |
| `pending_payment`, `processing: true`                            | Payment still processing (clock)             | Check again, View your order. **No second payment.**    |
| `pending_payment`, `outcome: error` (PayFast could not be asked) | We couldn't confirm your payment yet (clock) | Check again, View your order. **No second payment.**    |
| `pending_payment`, the last attempt declined, cancelled or left  | Payment not completed                        | Try paying again (at most 5 attempts), Cancel the order |
| `pending_payment`, no attempt yet                                | Pay for your order                           | Pay ₨X now, Cancel the order                            |
| `cancelled`                                                      | Order cancelled                              | Go to your cart, Continue shopping                      |
| `expired` (after a failed attempt the server says `failed`)      | Payment expired (Payment failed)             | Go to your cart, Continue shopping                      |

- **A start always follows a check.** "Place order and pay" and "Pay ₨X now" ask for a payment to be started; the screen starts it once the server says that none is under way.
- **After the browser closes** with nothing heard of the attempt, the screen asks once more 3 seconds later before it says "not completed": PayFast's record can be a moment behind.
- **While a payment is processing or unconfirmed**, the screen asks again by itself after 5, 10, 20 and 40 seconds, then every 2 minutes while it is in view. All payment calls share a limit of 120 an hour per network address, and phones on one mobile network often share an address.
- **At the deadline** (`expiresAt`) the screen asks once more, and the server releases the order.
- **Cancel the order** asks first. The order's items go back into the cart. An order paid meanwhile stays paid, and the screen says so.

## When things go wrong

| What happens                      | What the app does                                                                                                                                                                   |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Double tap                        | One tap at a time: the buttons wait, and a guard in the code drops the second tap. The server also answers a repeated `Idempotency-Key` with the first link.                        |
| No answer to a start              | The same tap is sent again with the same key after 1, 3 and 9 seconds (as placing an order). The next tap within 5 minutes still sends that key, so no attempt is wasted.           |
| Offline                           | The screen says so and its buttons wait. It checks by itself once the connection is back.                                                                                           |
| App killed while paying           | The order's number is kept on the phone until its payment is settled. Opened again, the app goes to the Payment screen, which checks (not when a link or a notification opened it). |
| Opened by PayFast's return link   | `bdh://payment/<id>` opens the same screen. With no number (the return could not be read) it opens the payment kept on the phone, else My orders.                                   |
| No browser on the phone           | A message; nothing was paid.                                                                                                                                                        |
| The shop switched PayFast off     | The server's message. An order already waiting can still be read and cancelled.                                                                                                     |
| Too many attempts, too many calls | The website's words ("Too many attempts for this order…"), or "Please wait a moment and check again."                                                                               |

**Kept on the phone** (`src/payments/pending.ts`, MMKV): the order's number, whether a guest placed it, and the cart as it was, so that it can be given back. Never the payment's state, a link, or a token: a guest's order token stays in the secure store, as before. A customer's entries are forgotten at logout.

## The other screens

- **Checkout:** the ways to pay show only while both `flags.onlinePayments` (`GET /api/app/config`, never saved on the phone) and `onlinePayments.enabled` (`GET /api/settings`) say so, and only those in `onlinePayments.methods`. Cash on delivery stays chosen until the customer picks another. With an online one chosen: the website's notice, and "Place order and pay".
- **My orders:** an order shows its status, and its payment beside it: "Awaiting payment" (amber) or "Paid" (green), as on the website. An order that was not paid shows only "Payment expired", "Payment failed" or "Payment cancelled".
- **Order details and confirmation:** "Order awaiting payment" with **Pay ₨X now**; "Order cancelled" when it was released; "Your payment was received online: nothing to pay on delivery" once paid.
- **Help:** the "How can I pay" answer follows the same switch (the website's `lib/faq.ts`).

## The website's part (its own pull request, merged first)

No migration. `POST /api/payments/start` answers the app with a link instead of a form; `/payment/open` and `/payment/app/<result>` stand between the app and PayFast; the status answers `processing`, and takes `check`; orders from the app stay out of Meta's Purchase when they are paid. See its `docs/PAYMENTS.md`, "The mobile app".

## Tests

- **Jest and React Native Testing Library:** every state above, the start and its retries, double taps, offline and back, the deadline, cancel and the cart, a cold start with a payment under way, the return link, checkout with the switch on and off, My orders and order details per state, screen-reader names and announcements.
- **Against the test stack** (`npm run e2e:api`): the app's own API functions, with the website's PayFast mock: paid, declined, cancelled on PayFast's page, still processing, a lost notice, expired, the same tap twice, another customer's order. Never the real PayFast.
- **Maestro:** `maestro/payfast.yaml` (pay, decline and pay again, cancel). Written and checked by Jest; it needs a phone or an emulator to run.

## Not checked here

- PayFast's real page: its sandbox (`ipguat.apps.net.pk`) answered 523 while this was built.
- The in-app browser on a real phone: how Chrome hands the customer back to the app, and Safari's sheet on an iPhone. The return page has a button for browsers that won't open the app by themselves.
