# Specification snapshot

This folder is a read-only copy of the app specification. Do not edit it here: change the source, then take a new snapshot.

| What               | Value                                                                    |
| ------------------ | ------------------------------------------------------------------------ |
| Source             | The website repository `bdh` (`../bdh`), `docs/APP` on `main`            |
| Source commit      | `a0fbd53` (PR #49: online payment in the app)                            |
| Taken on           | 30 December 2026                                                         |
| How                | `git archive a0fbd53 docs/APP`, then the files below removed; nothing else edited |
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

## Refreshing

```bash
mkdir -p /tmp/spec
git -C ../bdh archive --format=tar <commit> docs/APP | tar -x -C /tmp/spec
rsync -a --delete --exclude SOURCE.md /tmp/spec/docs/APP/ docs/spec/
# then remove the PDF and the PNGs over 1 MiB (the list above) from docs/spec, and update this file
```

The API contract is pinned separately: `openapi/openapi.yaml` and `openapi/PINNED_COMMIT` (`npm run api:sync -- <commit>`,
from the same website repository). It is pinned at `a0fbd53`, the commit of this snapshot, whose
`docs/APP/openapi.yaml` is byte-identical to it.
