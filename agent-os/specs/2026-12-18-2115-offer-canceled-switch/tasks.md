# Tasks: "Job no longer available" follows the "Job changed or canceled" switch (B257)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Approval note: every line traces to Edan's decision in backlog B257 (on B219's open question)
and product spec F17. Deleting old rows and the 400 are small, reversible calls (see shape.md).

- [x] 1. Spec: shape, acceptance, standards
- [x] 2. Red: pgTAP `supabase/tests/offer_canceled_switch.sql`, B219's Sam line in
      `cancel_tells_offered.sql` (now `job_changed` off), `messaging.test.ts`,
      `messaging.routes.test.ts`
- [x] 3. Contract: `notificationSwitchOf`, `notificationSwitchSchema`, `pnpm contract`
- [x] 4. Green, database: migration with `switch_of`, old rows, settings check, `record`
- [x] 5. Green, API: settings list from `notificationSwitches`
- [x] 6. `pnpm verify` green, reviews, retro, PR ready
