# Tasks: GPS point on status moves (B87)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Write failing tests for the point and permission steps in `status-point.test.ts` (red)
- [x] 3. `status-point.ts`: port, fake, move flow (explainer, denied, point or none) (green), refactor
- [x] 4. Add `expo-location` (pnpm --filter, SDK 58), `app.json` plugin, the adapter
- [x] 5. Wire: `use-job-work.ts` sends the point, job screen shows the explainer and denied views, texts in `en.ts`
- [ ] 6. `pnpm verify` green, reviewers, retro done, PR ready

Touches: apps/mobile/src/features/tech-job, apps/mobile/src/i18n, apps/mobile/app.json,
apps/mobile/package.json, pnpm-lock.yaml; no tables, no routes
