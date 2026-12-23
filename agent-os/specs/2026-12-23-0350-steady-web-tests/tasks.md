# Tasks: Steady web tests (B446)

Status: approved
Spec approved by: not needed, tests and test config only with no product behavior change (autopilot, 2026-12-23)

- [x] 1. Save spec documentation, measure the causes
- [x] 2. Red: `apps/web/test/steady-runner.test.ts` with its fixture, and `scripts/turbo-config.test.mjs`
- [x] 3. Green: `turbo.json` and the `dev` script
- [x] 4. Green: `apps/web/test/steady-runner.ts` on the `dom` project; drop `step()` from `job-type-tech-share.dom.test.tsx`
- [x] 5. Trim the two jobs tests, router import in `setup-invite`, `--bypass-lock` in both build tests
- [ ] 6. The "Run" lines, results in `shape.md` (left: a second run under 16 loops)
- [x] 7. `standards/web/app.md` (Tests): the runner in place of the `step()` note
- [x] 8. `pnpm verify` green, retro done, PR updated
