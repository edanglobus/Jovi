# References for B200

- `agent-os/specs/2026-12-15-1030-job-queue/`: the queue this hardens (B172); PR #260 reviews
- `apps/api/src/platform/queue.ts`, `supabase/migrations/20261215103300_work_queue.sql`, `supabase/tests/queue.sql`
- `apps/api/src/platform/outside-transaction.ts` (B175), `packages/shared/src/permissions.ts` (`PermissionKey`)
- `agent-os/standards/security/permissions.md` (live `platform.can()` before any side effect)
