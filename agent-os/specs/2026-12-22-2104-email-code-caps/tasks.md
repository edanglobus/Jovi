# Tasks: Count the emailed code limits per purpose (B411)

Status: approved
Spec approved by: Edan, on 2026-12-22 ("All yes" in the project chat; issue #695, option 1)

Approval note: this changes how B132 choice 2 (#210) is counted: 5 codes an hour per address and
per purpose, was 5 for all purposes. The IP and day caps stay. A reserved share of the day cap for
delete codes was not part of the question: default is not now.

- [x] 1. Spec
- [ ] 2. Red: pgTAP for the new function, route, email change and db tests; the B391 line "5 codes
      of any purpose" is replaced (see `shape.md`)
- [ ] 3. Green: migration `20261223060000_email_code_caps.sql`, port, `sendUnderLimits`, db repo,
      memory store, `business_isolation.sql` list
- [ ] 4. Contract texts and `pnpm contract`; notes in the B132 and B391 specs; `supabase/AGENTS.md`
- [ ] 5. `pnpm verify` green, reviews, retro, PR ready
