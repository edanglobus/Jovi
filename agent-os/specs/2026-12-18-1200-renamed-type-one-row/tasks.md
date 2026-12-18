# Tasks: renamed job type shows as one row (B238)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

- [x] 1. Spec
- [x] 2. Failing pgTAP tests (red) in `supabase/tests/renamed_type_one_row.sql`
- [x] 3. Migration: `jobs.latest_job_types`, `analytics.breakdowns_of`, `analytics.my_month_of` group by the newest version
- [x] 4. Docs: B112 spec Out of scope points here; `supabase/AGENTS.md` door list
- [ ] 5. `pnpm verify` green, reviewers, PR ready
