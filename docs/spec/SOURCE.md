# Specification snapshot

This folder is a read-only copy of the app specification. Do not edit it here: change the source, then take a new snapshot.

| What               | Value                                                                    |
| ------------------ | ------------------------------------------------------------------------ |
| Source             | `/media/ahtasham/Partion C6/projects/bdh-app-design/docs/APP`            |
| Source commit      | `4877e90f88300f8246ab9a3dca6d90242357883b` ("docs: app readiness audit") |
| Taken on           | 21 November 2026                                                         |
| How                | `git archive <commit> docs/APP`, then the files below removed            |
| Website (baseline) | `bdh` `origin/main` at `d0cd952`: the vendored code in `src/shared/`     |

## Left out (size)

The PDF and every PNG larger than 1 MB. They are in the source at the same commit.

- `design/BDH-app-designs.pdf` (every PNG in one file)
- `design/00a-design-system-foundations.png`, `design/00b-design-system-components.png`, `design/00c-design-system-platforms.png` (their content is in `design/src/`: `tokens.json`, `generated/tokens.js`, `generated/icons.js`, `kit.css`)
- `design/contact-sheet-A.png`, `design/contact-sheet-B.png`, `design/contact-sheet-C.png` (the screen PNGs, one sheet per batch)
- `design/flow.png` (the tab map and the eight flows; described in `SCREENS_AND_FLOWS.md`)

## Refreshing

```bash
git -C ../bdh-app-design archive --format=tar <commit> docs/APP | tar -x -C /tmp/spec
# remove the PDF and the PNGs over 1 MB, copy over docs/spec, update this file
```

The API contract is pinned separately: `openapi/openapi.yaml` and `openapi/PINNED_COMMIT` (`npm run api:sync -- <commit>`).
