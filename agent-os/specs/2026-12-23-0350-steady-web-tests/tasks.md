# Tasks: Steady web tests (B446)

Status: approved
Spec approved by: not needed, tests and test config only with no product behavior change (autopilot, 2026-12-23)

- [x] 1. Save spec documentation, measure the causes
- [ ] 2. Red: `apps/web/scripts/steady-runner.test.ts` with its fixture in `apps/web/test/`, and `scripts/turbo-config.test.mjs`
- [ ] 3. Green: `turbo.json` and the `dev` script
- [ ] 4. Green: `apps/web/test/steady-runner.ts` on the `dom` project; drop `step()` from `job-type-tech-share.dom.test.tsx`
- [ ] 5. Trim the two jobs tests, router import in `setup-invite`, `--bypass-lock` in both build tests
- [ ] 6. The "Run" lines, results in `shape.md`
- [ ] 7. `standards/web/app.md` (Tests): the runner in place of the `step()` note
- [ ] 8. `pnpm verify` green, retro done, PR updated
