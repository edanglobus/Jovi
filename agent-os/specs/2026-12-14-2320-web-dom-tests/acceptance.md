# Acceptance: Web DOM tests (B120)

Each line becomes one test with the same words. Tests are written before code.

## Test env

- [ ] Given a web test file named `*.dom.test.tsx`, when the web tests run, then it runs with a browser-like `document` (happy-dom)
- [ ] Given any other web test file, when the web tests run, then it runs in node with no `document`

## Drawer focus (B99 gap)

- [ ] Given a focused button that opens a Drawer, when the Drawer opens, then focus is on the drawer panel
- [ ] Given an open Drawer opened from a button, when it closes, then focus is back on that button
- [ ] Given an open Drawer, when Escape is pressed and the parent closes it through `onClose`, then focus is back on the opener
- [ ] Given an open Drawer with a footer button, when Tab is pressed on that last control, then focus wraps to the close button, and Shift+Tab there wraps back to the footer button

## Permissions

- No permission change: test tooling only; the Drawer shows, the API decides

## Out of scope

- Structure check pairs `*.dom.test.*` with its source (after PR #128 merges; #128 also changes `scripts/check-structure.mjs`):
  - Given `Thing.dom.test.tsx` next to `Thing.tsx`, when `pnpm structure` runs, then it passes
  - Given `Thing.dom.test.tsx` with no `Thing.ts(x)` and no `index.ts` in its folder, when `pnpm structure` runs, then it fails naming that file
- B100 dashboard hook tests (Try again asks again, balances not asked): B100 not built yet; it can use `*.dom.test.tsx`
- Moving existing `renderToString` tests to the DOM env
- Browser (Playwright) end-to-end tests
- DOM tests for `apps/mobile`
