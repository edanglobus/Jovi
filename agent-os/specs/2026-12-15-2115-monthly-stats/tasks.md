# Tasks: `monthly_stats` summary (B177)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [ ] 2. Red: pgTAP `supabase/tests/monthly_stats.sql` (Kept up to date, Insights read it,
      Nightly check answer and job lines, Permissions, Schema RLS line); add
      `analytics.monthly_stats` to `business_isolation.sql` (rows of A and B, checked by name)
      and its functions to the refused list; one `hot_query_plans.sql` check;
      `apps/api/src/modules/analytics/adapters/db/monthly-stats.db.test.ts` for the two warning
      lines and the two-transactions line. Existing tests stay unchanged
- [ ] 3. Green: migration `supabase/migrations/20261215230000_monthly_stats.sql`: table, key
      index, RLS, `jobs.closed_rows_in`, refresh and rebuild functions, triggers on `jobs.jobs`,
      `jobs.job_parts` and `identity.businesses`, `stats_numbers`, `month_numbers` and
      `history_months` replaced to read it, backfill, `check_monthly_stats` and the
      `check-monthly-stats` cron job; `audit_log.sql` excludes the table by exact name
- [ ] 4. Docs: `architecture.md` (summary kept by trigger, not a listener), `supabase/AGENTS.md`
      pg_cron line names the new job, `standards/database/audit-and-delete.md` names
      `analytics.monthly_stats` as derived (no audit trigger, no soft delete), comments in
      `month.repo.ts` and `archive.repo.ts`
- [ ] 5. `pnpm verify`, `scripts/db-test.sh` and `pnpm test:db` green, retro done, PR ready
