# Specification snapshot

This folder is a read-only copy of the app specification. Do not edit it here: change the source, then take a new snapshot.

| What               | Value                                                                    |
| ------------------ | ------------------------------------------------------------------------ |
| Source             | `/media/ahtasham/Partion C10/projects/bdh-app-design/docs/APP` (branch `docs/app-readiness-pack`) |
| Source commit      | `44e3e58` ("docs: app contract marks push existing and whatsapp confirm-only (m0d, m0e)"); `design/` unchanged since `4877e90` |
| Taken on           | 21 November 2026; the text files and `openapi.yaml` again on 3 and 12 December 2026 (the 8 files `44e3e58` changed) |
| How                | `git archive <commit> docs/APP`, then the files below removed            |
| Website (baseline) | `bdh` `origin/main`: `d0cd952` (M2), `e455423` and `faebcba` (M3, courier delivery) for the vendored code in `src/shared/` (each file names its commit); `fe0db65` (M0d push, M0e WhatsApp) for M5 |

## Left out (size)

The PDF and every PNG larger than 1 MB. They are in the source at the same commit.

- `design/BDH-app-designs.pdf` (every PNG in one file)
- `design/00a-design-system-foundations.png`, `design/00b-design-system-components.png`, `design/00c-design-system-platforms.png` (their content is in `design/src/`: `tokens.json`, `generated/tokens.js`, `generated/icons.js`, `kit.css`)
- `design/contact-sheet-A.png`, `design/contact-sheet-B.png`, `design/contact-sheet-C.png` (the screen PNGs, one sheet per batch)
- `design/flow.png` (the tab map and the eight flows; described in `SCREENS_AND_FLOWS.md`)

## Local decisions that replace parts of the snapshot

The snapshot's text stays as it was copied; these decisions, made after it, win where they differ.

- **Wi-Fi only, no USB cable and no `adb reverse` (owner, 21 November 2026).** This replaces the
  "Android phone (USB debugging on)" and `adb reverse tcp:3100 tcp:3100` lines in STACK_AND_PLAN.md
  "Start the build", and the "Android phone `http://127.0.0.1:3100` with `adb reverse`" value in its
  "Environment variables" table. Development uses `http://<computer LAN IP>:3100` (`npm run lan:env`),
  Metro over Wi-Fi (`npm start`, or `npm run start:tunnel`), and `npm run api:lan` while the test stack
  listens on `127.0.0.1` only. Steps, firewall ports and router isolation: README.md "Run on an Android
  phone over Wi-Fi".

## Refreshing

```bash
git -C ../bdh-app-design archive --format=tar <commit> docs/APP | tar -x -C /tmp/spec
# remove the PDF and the PNGs over 1 MB, copy over docs/spec, update this file
```

The API contract is pinned separately: `openapi/openapi.yaml` and `openapi/PINNED_COMMIT` (`npm run api:sync -- <commit>`).
