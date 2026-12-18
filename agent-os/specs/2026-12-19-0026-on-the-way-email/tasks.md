# Tasks: "on the way" email to the customer (B128)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation (shape, acceptance, standards, references)
- [ ] 2. Red: pgTAP `supabase/tests/on_the_way_email.sql` (event, function answers, grants)
- [ ] 3. Red: messaging unit tests (on-the-way listener, prepare kind on_the_way) and a db test
- [ ] 4. Green: migration `20261219091000_on_the_way_email.sql` (jobs trigger, doors,
      `messaging.on_the_way_email`)
- [ ] 5. Green: messaging listener, repo read, text, `prepareCustomerEmail` kind, subscribe
- [ ] 6. Green: email port wiring in `app.ts` and `server.ts`
- [ ] 7. Refactor; `supabase/AGENTS.md` definer list and architecture.md events line updated
- [ ] 8. `pnpm verify` green, retro done, PR ready
