# Tasks: Count the emailed code limits per purpose (B411)

Status: draft
Spec approved by: waiting for the autopilot run's go ahead, not Edan by name

Approval note: the lines come from backlog row B411 (`ready`), not from `v0-acceptance.md`. They
change how B132 choice 2 is counted: Edan OK'd "5 codes per email address per hour" (#210), and
this makes it 5 per purpose. The numbers and the IP and day caps stay.

- [x] 1. Spec
- [ ] 2. Red: pgTAP for the new function, route, email change and db tests; the B391 line "5 codes
      of any purpose" is replaced (see `shape.md`)
- [ ] 3. Green: migration `20261223030000_email_code_caps.sql`, port, `sendUnderLimits`, db repo,
      memory store, `business_isolation.sql` list
- [ ] 4. Contract texts and `pnpm contract`; notes in the B132 and B391 specs; `supabase/AGENTS.md`
- [ ] 5. `pnpm verify` green, reviews, retro, PR ready
