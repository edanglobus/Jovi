# Plan: DOM test pairing (B136)

B120 added `*.dom.test.tsx` but left the structure script alone while PR #128 changed it.
Today `scripts/check-structure.mjs` strips only `.db`, so `Drawer.dom.test.tsx` looks for
`Drawer.dom.tsx`, misses, and passes only because `features/ui/` has an `index.ts`. A DOM test
in a folder with no door and no source would wrongly pass or a valid one would wrongly fail.

1. Save spec documentation
2. Red: `scripts/check-structure.test.mjs` (node --test, picked up by `pnpm test:scripts`)
3. Green: strip `.dom` as well as `.db` before `.test` (one regex change)
4. Rename `Icon.dom.test.tsx` to `env.dom.test.tsx` (it tests the env, not `Icon`)
5. Docs: `standards/global/folder-structure.md` test line; `pnpm verify`, PR
