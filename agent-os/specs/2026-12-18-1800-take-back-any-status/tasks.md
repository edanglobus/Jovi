# Tasks: Take back or reassign a job at any open status (B234)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Approval note: every line traces to Edan's answer on #333 (any status, Arrived included; the
tech on the job always told; the new tech told on reassign), the approved web design notes
(`188:9350`, `188:9768`), product spec F1 and F17, and the B109, B147 and B233 specs. Whether
"always" overrides a tech's own F17 setting is out of scope (needs Edan).

- [x] 1. Spec: shape, acceptance, standards; contract answer fields `newTechNotified`
      (`takeBackJob`) and `techNotified` (`assignJob`)
- [x] 2. Red: pgTAP `supabase/tests/take_back_any_status.sql`; B109 pgTAP lines for arrived
      moved here; `take-back.test.ts`, `take-back.routes.test.ts`, `offers.test.ts` (assign);
      web `assign.test.ts`; `pnpm contract`
- [x] 3. Green, database: migration replacing `jobs.check_status_move`,
      `dispatch.take_back_job`, `dispatch.assign_job`
- [x] 4. Green, API: repos and use cases, `assignJob` gets the outbox
- [x] 5. Green, web: `drawerKind`, `drawerNote`, i18n keys
- [ ] 6. `pnpm verify` green, reviews, retro, PR ready
