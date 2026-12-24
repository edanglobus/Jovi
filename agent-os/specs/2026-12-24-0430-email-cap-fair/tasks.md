# Tasks: a fair email cap for several businesses (B526)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-24
Every part is named in backlog row B526. The picks in `shape.md` under "Autopilot defaults" are ours

- [x] 1. Spec
- [x] 2. Red, SQL: `supabase/tests/email_cap_fair.sql`; `email_cap_owner` in the `jovi_api` list of
      `business_isolation.sql`. `try_later.sql` moves several rows of one business to one time: give them
      times or businesses of their own, and keep what each test checks
- [x] 3. Red, API: `email-cap`, `email.test.ts`, on the way, email change, invites, the quota through a real worker.
      Tests of B467 that name `email_per_business` say `email_per_owner`. Two that list every alert get
      `email_receipts_cap_reached` too, and one invite test finds its call by name (the owner is read first)
- [x] 4. Migration `20261224110000_email_cap_fair.sql`: `platform.email_cap_owner`; `event_later` and
      `queue_later` with places
- [x] 5. `email-cap.ts`: `ownerOf`, `countNotice`, `waitOnQuota`, the two alerts; `app.ts` wires them.
      `open` needs the owner, so invites read it before the transaction
- [x] 6. `quota` in the email port, the Resend adapter and `platform/email-failure.ts` (not in `notRetriedReason`)
- [x] 7. `on-the-way.ts` skips on `TryLater`; `confirmEmailChange` counts its notice
- [x] 8. `alerts.tf`: both names. `terraform fmt`; no apply (Edan's, with #837)
- [x] 9. Docs: `reference/infrastructure.md` (30 per owner, notices count), `standards/api/events.md` (turns),
      `supabase/AGENTS.md`, `infra/README.md` when it lists the alerts, the header of `email-cap.ts`
- [ ] 10. Reviews (code, spec, security, db), `pnpm verify`, `pnpm test:db`, retro, PR ready
