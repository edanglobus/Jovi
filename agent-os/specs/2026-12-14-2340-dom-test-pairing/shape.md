# Shape: DOM test pairing (B136)

Traces to the B120 spec (`2026-12-14-2320-web-dom-tests`: `shape.md` "Structure script",
`acceptance.md` and `tasks.md` "Out of scope") and backlog row B136. No API, contract or DB change.

## Script change (smallest)

- `scripts/check-structure.mjs`, test pairing regex: `(?:\.db)?` becomes `(?:\.(?:db|dom))?`.
  `x.db.test.ts` and `x.dom.test.tsx` both pair with `x.ts` / `x.tsx`; the folder `index.ts`
  fallback stays (tests of a feature's door, e.g. `components.test.tsx`)
- Nothing else in the script changes. It already runs from the current folder (`git ls-files`,
  relative `existsSync`), so a test can run it in a temp git folder with `cwd`

## Script test

- New `scripts/check-structure.test.mjs` (node --test, like `deploy-plan.test.mjs`): make a temp
  folder, `git init`, write files, run `node <abs path>/check-structure.mjs` with `cwd` there,
  check exit code and stderr
- Fixture files go under an allowed top-level folder in a subfolder with no `index.ts` door that
  the script does not require one for (e.g. `scripts/fixture/`), so only the pairing rule speaks
- Cases: dom test with source passes; dom test with no source and no door fails naming the file;
  `.db.test.ts` with source still passes (regression for #128)

## Icon.dom.test.tsx (reviewer note on #141)

- It checks the test env (`document` exists), not `Icon`. Rename to
  `apps/web/src/features/ui/env.dom.test.tsx`, next to `env.test.ts` (its node twin). Both pair
  through the folder door `index.ts`, as `env.test.ts` does today. Content unchanged; still in the
  vitest `dom` project by name

## Not in this item

- Pairing for other suffixes (none exist). Moving env checks out of `features/ui/`
