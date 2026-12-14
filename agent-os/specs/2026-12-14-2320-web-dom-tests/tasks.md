# Tasks: Web DOM tests (B120)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot; traces to B99 shape.md Drawer focus line and backlog row B120) on 2026-12-14

- [x] 1. Save spec documentation
- [ ] 2. Write failing tests (red): `apps/web/src/features/ui/Drawer.dom.test.tsx`, env checks (one `.dom.test`, one node test), `scripts/check-structure.test.mjs`
- [ ] 3. Make them pass (green): `happy-dom` dev dependency in `apps/web`, vitest `projects` node + dom, structure script pairs `*.dom.test.*` with its source
- [ ] 4. Docs: `standards/web/app.md` Tests line, `standards/testing/test-types.md`, `apps/web/AGENTS.md`, comment in `vitest.config.ts`
- [ ] 5. `pnpm verify` green, retro done, PR opened
