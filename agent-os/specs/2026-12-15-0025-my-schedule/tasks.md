# Tasks: Tech "My schedule" (B138)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation; contract `getMySchedule`, `scheduleJobSchema` (not in `jobRoutes` yet)
- [ ] 2. Tests (red): pgTAP `supabase/tests/my_schedule.sql` for `jobs.my_schedule`; repo and route tests; app logic tests (grouping, labels, reminder line, chips, states). Add the route to `jobRoutes`, `pnpm contract`, stage `openapi.yaml`
- [ ] 3. Migration (new file, function only, no table change); repo, use case, route in `modules/jobs` (green)
- [ ] 4. App: `features/my-schedule` logic, hook with 15 s refresh, screen and states, `app/my-schedule.tsx`, "My schedule" row on Today, i18n (green)
- [ ] 5. Docs, `pnpm verify`, reviewers, retro, PR ready
