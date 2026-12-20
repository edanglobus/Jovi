# Tasks: evening summary push (B294)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-20

Every acceptance line traces to Edan's answer on #449 (time, audience, channel, content) or to
the reference docs (product spec F7, F17, 8; v0-acceptance stuck rule).

- [x] 1. Save spec documentation (shape, acceptance, standards, references); no route, so no
      contract
- [ ] 2. Red: pgTAP `supabase/tests/evening_summary.sql`; definer list in
      `business_isolation.sql`
- [ ] 3. Red: `evening-summary-text.test.ts`, `evening-summary.test.ts` (handler with fakes),
      wiring line, DB test (due item to push fake through the worker)
- [ ] 4. Green: migrations `20261220180000_evening_summaries.sql`,
      `20261220180100_evening_summary.sql`
- [ ] 5. Green: queue kind, words, handler, repo, `messagingQueueHandlers` entry
- [ ] 6. Refactor; docs: `supabase/AGENTS.md` cron and definer lines, `architecture.md`
      messaging row, ADR 0018 note (evening summary on the queue)
- [ ] 7. `pnpm verify` green, retro done, PR ready
