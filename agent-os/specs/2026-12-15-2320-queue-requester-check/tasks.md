# Tasks: queue items check the requester's right again before they run (B225)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. pgTAP `supabase/tests/queue_requester_check.sql`: requester and re-check lines, `person_can` grants (red)
- [x] 3. Migration `20261215232000_queue_requester_check.sql`: `requested_by` with index, `dropped` state, `platform.person_can`, `platform.can` calls it, `enqueue` saves the requester, `claim_queue` drops rows whose requester lost the action (green)
- [x] 4. `platform/queue.db.test.ts`: end to end dropped line (red, then green)
- [x] 5. Docs: `architecture.md` slow work line (requester re-checked at claim); `standards/security/permissions.md` queue line; comment in `platform/queue.ts` that dropped rows never reach the worker
- [x] 6. Review fix: key and state check added `not valid` and validated in `20261215232020`; indexes in `20261215232010`; `clean_outbox_and_queue` deletes old `dropped` rows too
- [x] 7. `pnpm verify`, `scripts/db-test.sh` and `pnpm test:db` green, retro done, PR ready
