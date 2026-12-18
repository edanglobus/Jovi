# Acceptance: DOM test pairing (B136)

Each line becomes one test with the same words. Tests are written before code.

## Structure check (from B120 Out of scope)

- [ ] Given `Thing.dom.test.tsx` next to `Thing.tsx`, when `pnpm structure` runs, then it passes
- [ ] Given `Thing.dom.test.tsx` with no `Thing.ts(x)` and no `index.ts` in its folder, when `pnpm structure` runs, then it fails naming that file
- [ ] Given `thing.db.test.ts` next to `thing.ts`, when `pnpm structure` runs, then it passes

## Permissions

- No permission change: repo tooling only

## Out of scope

- Other test suffixes; moving the env checks out of `features/ui/`
