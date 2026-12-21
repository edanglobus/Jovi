# Tasks: Past job in full on the phone (B316)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-21

Every line traces to product spec 1 (records with amount), F3 (status changes with time), F4
(close and split; v0-acceptance F4 examples), F12 (owner sees all closed jobs), 8.6 (deny by
default), and the approved designs 73:4165 and 268:9504. The download button is a product call
(needs-edan #582) and out of scope; choices in `shape.md` "Decisions" are small and reversible.

- [x] 1. Save spec documentation; contract `getJobMoney` in `contract/jobs.ts` (exported from
      `@jovi/shared`, not yet in `jobRoutes`)
- [x] 2. Red (`test-writer`): add the route to `jobRoutes`, `pnpm contract`, stage
      `openapi.yaml`; API route and db tests; phone `past-job.test.ts` (money rows, timeline
      lines, card states) and `search.test.ts` (row routes)
- [x] 3. Migration `jobs.job_money(business, job)`, `JobMoneyRepo`, `application/get-job-money.ts`,
      `job-money.routes.ts`, wiring in `index.ts`
- [x] 4. Phone: `moneyRows`, `timelineLines`, `use-job-money.ts`, `MoneyCard`, `TimelineCard`
      in `PastJobScreen` under Close photo; `pastJob.money.*`, `pastJob.timeline.*` text
- [x] 5. Phone: `jobRowRoute` in `features/search`, used by `JobsList.tsx`
- [ ] 6. Check on a device: Money card, failed money with Try again, timeline, Jobs list tap.
      Skipped in autopilot (no device); Edan checks on the next build
- [x] 7. `pnpm verify` green, retro done, PR ready
