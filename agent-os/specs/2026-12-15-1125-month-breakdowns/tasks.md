# Tasks: Monthly breakdowns API and web cards (B191)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation; contract `getMonthBreakdowns` in `packages/shared/src/contract/analytics.ts` (not in `analyticsRoutes` yet)
- [x] 2. Failing tests (red): contract (`highlightSchema`, answer shape); migration functions in `supabase/tests` (numbers, time zone, scope, highlights, 42501); route tests in `insights.routes.test.ts`; web `breakdowns.ts` (highlight words, bars, Other folding, tech rows, state) and cards with `renderToString`. Add the route to `analyticsRoutes`, run `pnpm contract`, stage `apps/api/openapi.yaml`
- [x] 3. Migration: `jobs.done_in`, `analytics.breakdowns_of`, `analytics.month_breakdowns` (definer, granted to `jovi_api` only for the last)
- [x] 4. API: `application/get-month-breakdowns.ts`, port `MonthBreakdownsRepo`, `adapters/db/breakdowns.repo.ts`, route in `insights.routes.ts`, wired in `index.ts`
- [x] 5. Web: `features/insights/breakdowns.ts`, `hooks/use-breakdowns.ts`, `components/Highlights.tsx`, `RevenueTrendCard.tsx`, `JobTypeProfitCard.tsx`, `TechRevenueCard.tsx`, on `pages/insights-page.tsx`; words in `src/i18n/en.ts`
- [x] 6. Docs: `apps/api/AGENTS.md` or analytics notes if they change (none changed)
- [ ] 7. `pnpm verify` green, reviewers, retro, PR ready
  - [x] `pnpm verify` green
  - [x] Reviewers ran: code-reviewer, spec-verifier, security-reviewer, db-reviewer
  - [x] Review fixes: top_job_type share above 10000 skipped, tie-break fixtures, no user id refused, rows keyed by id
  - [ ] Retro, PR ready
