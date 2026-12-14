# Shape: Web DOM tests (B120)

Traces to B99 `shape.md` item 5 (Drawer: "focus goes into it on open and back on close; Tab and
Shift+Tab wrap inside it") and backlog row B120. No API, contract or DB change.

## Choice: happy-dom

- Neither `happy-dom` nor `jsdom` is in `pnpm-lock.yaml` today; vitest 5.1.2 lists both as
  optional peers (`happy-dom: '*'`, `jsdom: '*'`)
- `happy-dom` (^21) has 3 small dependencies and starts faster; `jsdom` pulls a large tree.
  We need `document`, `focus()` / `document.activeElement`, keyboard events: happy-dom has them
- Dev dependency of `apps/web` only. No `@testing-library/*`: tests mount with
  `react-dom/client` `createRoot` and React's `act`, so no new runtime or helper package

## Opt-in per file

- A web test that needs a DOM is named `*.dom.test.tsx` (or `.ts`). Everything else stays in
  node and stays fast
- `apps/web/vitest.config.ts` gets two `projects`: `node` (`src/**/*.test.{ts,tsx}`, excludes
  `**/*.dom.test.*`, environment `node`) and `dom` (`src/**/*.dom.test.{ts,tsx}`, environment
  `happy-dom`). The name is the one switch: no `// @vitest-environment` comments
- `pnpm --filter @jovi/web test` and `pnpm test` run both projects; turbo is unchanged
- A small mount helper, if needed, lives in `apps/web/test/` (vitest helpers stay outside `src/`)

## Structure script (out of scope: after PR #128 merges)

- Moved out of B120: open PR #128 also changes `scripts/check-structure.mjs`. Do it after #128 merges

- `scripts/check-structure.mjs` pairs a test with its code by name: `Drawer.dom.test.tsx` must
  find `Drawer.tsx` (strip `.dom` before `.test`). Today it falls back to the folder's
  `index.ts`, which hides a missing source in folders without a door (e.g. `components/`)
- New `scripts/check-structure.test.mjs` (node --test, part of `pnpm test:scripts`) runs the
  script in a temp git folder for the pass and fail case

## DOM tests

- `apps/web/src/features/ui/Drawer.dom.test.tsx`: focus in on open, back to the opener on close
  (by prop change and by Escape / close button through `onClose`), Tab and Shift+Tab wrap with
  real `querySelectorAll` (B99 tested the wrap only with plain objects)

## Not in this item

- B100 dashboard hook checks ("Try again asks again", balances not asked): B100 is not built
  yet (row `ready`). Once it lands, its hook tests can use `*.dom.test.tsx`; noted for B100
