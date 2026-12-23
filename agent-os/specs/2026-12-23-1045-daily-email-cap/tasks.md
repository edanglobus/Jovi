# Tasks: daily cap on customer and invite emails (B467)

Status: approved
Spec approved by: autopilot default (project instruction 8: small, reversible security limit) on 2026-12-23
The need is backlog row B467. The numbers and what waits are our picks, not in the V0 acceptance, so this
does not say Edan approved them. His questions are in `shape.md`; none stops the build

- [x] 1. Spec; the `rate_limited` text of the two invite routes, `pnpm contract`
- [ ] 2. Red, SQL: `try_later.sql`; both functions in the `jovi_api` list of `business_isolation.sql`
- [ ] 3. Red, API: `email-cap` (memory and database), workers with `TryLater`, listeners, invites, codes
- [ ] 4. Migration `20261223228000_try_later.sql`: `platform.event_later`, `platform.queue_later`
- [ ] 5. `platform/try-later.ts`; `outbox.ts` and `queue.ts` catch it
- [ ] 6. `platform/email-cap.ts`: numbers, the count, the alerts; `EMAIL_CODES_PER_DAY` moves here
- [ ] 7. Messaging and support send through it; on the way skips instead of waiting
- [ ] 8. Invites: two more checks in `countEmail`, `Retry-After` to midnight, alerts after the transaction
- [ ] 9. Docs: the cap in `reference/infrastructure.md` and `standards/api/events.md` (`TryLater`), a
      line in `supabase/AGENTS.md`, the B467 notes in `invites.repo.ts`
- [ ] 10. Reviews (code, spec, security, db), `pnpm verify`, `pnpm test:db`, retro, PR ready
