# Specification snapshot

This folder is a read-only copy of the app specification. Do not edit it here: change the source, then take a new snapshot.

| What               | Value                                                                    |
| ------------------ | ------------------------------------------------------------------------ |
| Source             | The website repository `bdh` (`../bdh`), `docs/APP` on `main`            |
| Source commit      | `84a090d` (W5, PR #40, "docs/APP as built"); unchanged at `9323926` (W6, PR #42) |
| Taken on           | 28 December 2026                                                         |
| How                | `git archive 84a090d docs/APP`, then the files below removed; nothing else edited |
| Website (baseline) | `bdh` `origin/main`: `d0cd952` (M2), `e455423` and `faebcba` (M3, courier delivery) and `0edb15e` (W4; `faq`, `order-tutorial` and `return-policy` vendored there in A3) for the vendored code in `src/shared/` (each file names its commit); `fe0db65` (M0d push, M0e WhatsApp) for M5 |

Until 28 December 2026 this snapshot was taken from the design worktree `bdh-app-design` (branch
`docs/app-readiness-pack`, last `44e3e58`). The specification moved to the website's `main` in W2 (PR #35,
13 December 2026); that worktree is no longer the source.

## Left out (size)

The PDF and every PNG larger than 1 MiB. They are in the source at the same commit.

- `design/BDH-app-designs.pdf` (every PNG in one file)
- `design/00a-design-system-foundations.png`, `design/00b-design-system-components.png`, `design/00c-design-system-platforms.png` (their content is in `design/src/`: `tokens.json`, `generated/tokens.js`, `generated/icons.js`, `kit.css`)
- `design/contact-sheet-A.png`, `design/contact-sheet-B.png`, `design/contact-sheet-C.png` (the screen PNGs, one sheet per batch)
- `design/flow.png` (the tab map and the eight flows; described in `SCREENS_AND_FLOWS.md`)

## App decisions the snapshot does not describe yet

The snapshot's text stays as it was copied. These decisions were made while the app was brought to parity
with the website, after the text was written; they win where they differ. Each plan has the detail. They are
to be taken into the website's `docs/APP` by a later change, then a new snapshot.

- **Help shows the website's seven rows** in its order and words (How to order, Track your order, FAQ,
  Shipping policy, Return & refund policy, Privacy policy, Terms & conditions), on Account, on About and in
  the Home footer, not the four in SCREENS_AND_FLOWS: [help-info-parity](../plans/help-info-parity.md).
- **The profile card shows the name and contact only,** with no address (FEATURES lists the address; design
  28 and the website's account menu don't show it): [account-parity](../plans/account-parity.md).
- **The Filters sheet's category filters the product list in place,** in the Search tab; the website's
  category pills open the category's page instead: [catalog-filters](../plans/catalog-filters.md).
- **The catalog headers keep the screen names** ("Products", "Categories", "Brands") with the website's leads
  under them, and the website's words win where the designs differ: [catalog-text](../plans/catalog-text.md).
- **A guest's details are remembered on the phone after an order,** as the website remembers them in the
  browser: the name, phone, email, address and the delivery city last chosen, in `expo-secure-store` (key
  `guestCheckout`, `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`). They are sent only to the website: with the order,
  and the city with the price quote. "Not
  you? Clear saved details" on Checkout forgets them. On iOS, secure-store data can outlive an uninstall.
  DATA_AND_SECURITY and SCREENS_AND_FLOWS (Checkout) don't describe this yet:
  [cart-checkout-parity](../plans/cart-checkout-parity.md), `src/checkout/guestDetails.ts`.
- **A guest's order is held in memory only,** never in the offline cache, because it holds their name, phone
  and address (NON_FUNCTIONAL's cache table has no row for it). A guest's confirmation therefore needs a
  connection after the app restarts: [orders-parity](../plans/orders-parity.md).

## Refreshing

```bash
mkdir -p /tmp/spec
git -C ../bdh archive --format=tar <commit> docs/APP | tar -x -C /tmp/spec
rsync -a --delete --exclude SOURCE.md /tmp/spec/docs/APP/ docs/spec/
# then remove the PDF and the PNGs over 1 MiB (the list above) from docs/spec, and update this file
```

The API contract is pinned separately: `openapi/openapi.yaml` and `openapi/PINNED_COMMIT` (`npm run api:sync -- <commit>`,
from the same website repository). It is pinned at `0edb15e` (W4), whose `docs/APP/openapi.yaml` is byte-identical to this
snapshot's.
