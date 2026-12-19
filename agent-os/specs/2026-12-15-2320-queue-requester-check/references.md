# References for B225

- Backlog B225 (from the B200 review, PR #320/#323; B173 exports)
- `agent-os/specs/2026-12-15-1735-queue-hardening/` (B200), `agent-os/specs/2026-12-15-2110-queue-kinds-table/` (B224), `agent-os/specs/2026-12-15-1030-job-queue/` (B172)
- `supabase/migrations/20261215103300_work_queue.sql`, `20261215215000_queue_kinds.sql`, `20261213113500_many_businesses.sql` (`platform.can`)
- `apps/api/src/platform/queue.ts`, `queue.db.test.ts`; `supabase/tests/queue_requester_check.sql`
- `agent-os/standards/security/permissions.md`; `reference/product-spec.md` 8.6 (disabled tech loses access at once)
