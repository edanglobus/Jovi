# References for B224

- `agent-os/specs/2026-12-15-1735-queue-hardening/` (B200) and PR #320; B224 and B225 rows came from its security review (PR #323)
- `agent-os/specs/2026-12-15-1030-job-queue/` (B172)
- `supabase/migrations/20261215184000_queue_action_check.sql`, `20261215103300_work_queue.sql`
- `apps/api/src/platform/queue.ts`, `queue.test.ts`, `queue.db.test.ts`; `supabase/tests/queue.sql`, `business_isolation.sql`
- `agent-os/standards/security/permissions.md`, `agent-os/standards/database/rls.md`
