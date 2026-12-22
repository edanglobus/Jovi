# Tasks: load each web section on its own

Status: approved
Spec approved by: Edan (design review rows, PR 749, derived by autopilot) on 2026-12-23

- [x] 1. Measure the build, save the spec
- [ ] 2. Failing tests (red): `router.test.ts` (its `toBe(<Page>)` checks load the page first),
      `lazy-page.dom.test.tsx`, a build test for `ui.css`, `scripts/perf/bundle.test.mjs`,
      `scripts/web-bundle.test.mjs`. The dom tests that mount the real `routeTree` (`features/setup`,
      `session-end.dom.test.tsx`, also changed by #756) may need to wait for the page
- [ ] 3. `src/lazy-page.tsx`, `src/routes/pages/*`, lazy routes, router options
- [ ] 4. `sideEffects` in `apps/web`, `packages/ui`, `packages/shared`; compare the CSS size before and after
- [ ] 5. `measureFirstLoad`, `scripts/web-bundle.mjs`, the step in `ci.yml`
- [ ] 6. Look in Chrome: slow file, missing file (two page loads, no more), offline, New job open
- [ ] 7. Docs: `apps/web/AGENTS.md`, `standards/web/app.md` (a new page is a route and a page file),
      `standards/git/pull-requests.md`, `scripts/perf/README.md`
- [ ] 8. `pnpm verify` green, retro done, PR ready
