# Tasks: Today refreshes live on offers, team and business settings (B420)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

- [x] 1. Spec
- [ ] 2. Red: `supabase/tests/today_live_more.sql` and `live-signal.routes.db.test.ts`, seen failing (the "nothing signals" lines, the new-circle guards and part of Permissions may pass from the start)
- [ ] 3. Green: `supabase/migrations/20261223080000_today_live_more.sql`
- [ ] 4. `set constraints all immediate` in the merged pgTAP files that read a signal in one transaction
- [ ] 5. Realtime lines in `supabase/AGENTS.md`
- [ ] 6. `pnpm verify` and all database tests green, retro, PR filled
