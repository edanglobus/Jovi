# Standards for B214

- `web/app.md`: page states (loading, empty, error), reuse `LoadingState`, `ErrorState`, `EmptyState`, `Drawer` from `features/ui`; logic in plain `.ts`; `*.dom.test.tsx` for the page; `t()` words
- `global/errors.md`: a failure is shown, never silent
- `global/constants-and-text.md`: words in `src/i18n/en.ts`, "Try again" from `ui.error.retry`
- `global/encapsulation.md`, `global/reuse.md`: stay inside `features/money`, reuse B102/B196 pieces
- `testing/tdd.md`: Given/When/Then names, tests next to code
- Base: `../2026-12-15-1445-fix-requests-web/` (B196), `../2026-12-15-0715-web-money/` (B102)
