# Tasks: Price row shows the job type's price range in the web job drawer (B310)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-20

- [x] 1. Save spec documentation; contract change: `jobDetailSchema.jobType` gains
      `priceMinCents`, `priceMaxCents` (additive, no new route)
- [ ] 2. Red (test-writer): pgTAP lines in `supabase/tests/job_detail.sql`, contract test,
      `job-detail.repo` and `job-detail.routes` tests, web `share.test.ts` and drawer test,
      `features/ui` `priceRangeText` test, new-job `pricePlaceholder` test; update `JobDetail`
      fixtures; `pnpm contract`, stage `openapi.yaml`
- [ ] 3. Migration `20261220213000_job_detail_price_range.sql`: redefine `jobs.job_detail` from
      `20261220203400` with `price_min_cents`, `price_max_cents` in `job_type`; same grants
- [ ] 4. Repo maps the fields; update its header migration list
- [ ] 5. `features/ui` `priceRangeText` (door); `new-job` `pricePlaceholder` uses it;
      `features/jobs/share.ts` `priceText(quote, jobType)`; JobDrawer passes both
- [ ] 6. Update `supabase/AGENTS.md` (B310 adds the range to `job_detail`) and the
      `apps/web/AGENTS.md` jobs line; `pnpm verify` green, reviewers, retro, PR ready
