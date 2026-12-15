# Tasks: Web dashboard live through Supabase Realtime (B122)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Write failing tests (red): `features/dashboard/live.test.ts` (poll interval, throttle, back to live, hidden, lost access), `hooks/use-live-board.dom.test.tsx` with a fake `LiveJobs` (watch, stop on unmount and log out, ask on event), `features/auth` port tests (unconfigured stays down, adapter filter and stop), `supabase/tests/jobs_realtime.sql`
- [x] 3. `features/auth`: `live-jobs.ts` (port, unconfigured port), adapter in `supabase-auth-client.ts`, `liveJobs` on `getWebAuth()`, exports in `index.ts`
- [x] 4. `features/dashboard`: `live.ts`, `hooks/use-live-board.ts`, `use-dashboard.ts` takes the interval; page unchanged
- [x] 5. Migration `supabase/migrations/<ts>_jobs_realtime.sql`: signal table `jobs.board_changes` + trigger on `jobs.jobs`, only it published (guarded, idempotent); `business_isolation.sql` fixture
- [x] 6. Docs: `agent-os/standards/web/app.md` (live board line, publication note), B100 spec out-of-scope note points to B122
- [ ] 7. `pnpm verify` green (done 2026-12-15), reviewers, retro done, PR ready
  - [x] reviewers: code, spec, security, db reviewers ran (2026-12-15): no blockers
  - [ ] retro done, PR ready
