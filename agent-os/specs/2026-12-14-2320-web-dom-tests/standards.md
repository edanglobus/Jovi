# Standards for B120

- `testing/tdd.md`: red first, Given/When/Then names, one test per acceptance line
- `testing/test-types.md`: add "web DOM test" (`*.dom.test.tsx`, happy-dom) next to unit tests
- `web/app.md` (Tests): node + `renderToString` stays the default; DOM only for what needs a
  browser (focus, real events, hooks)
- `global/folder-structure.md`: tests next to code; `*.dom.test.tsx` pairs with its source file
- `global/encapsulation.md`, `pnpm boundaries`: vitest helpers in `apps/web/test/`, not `src/`
- `global/reuse.md`: no new test library when React's `act` + `createRoot` do the job
