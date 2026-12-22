# Tasks: Today refreshes live on questions, settle-ups and availability (B413)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

- [x] 1. Spec, and the contract text with `openapi.yaml`
- [ ] 2. Red: `supabase/tests/today_live_signals.sql`, the signal lines seen failing (the "nothing signals", correction and Permissions guards may pass from the start)
- [ ] 3. Green: `supabase/migrations/20261223010000_today_live_signals.sql`, triggers only
- [ ] 4. Realtime line in `supabase/AGENTS.md` names the three new tables
- [ ] 5. `pnpm verify` and all database tests green, retro, PR filled
