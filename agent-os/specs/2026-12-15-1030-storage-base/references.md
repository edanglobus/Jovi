# References for B170

- `agent-os/product/scale-1000.md`: rows B170-B174 and the shared Storage rules
- `agent-os/product/reference/product-spec.md` 8 (data model `attachments`, four buckets), 8.6 (see jobs, signed links)
- `apps/api/src/integrations/auth-session/supabase.ts`: a Supabase REST adapter (fetch, step and status only in errors)
- `apps/api/src/integrations/sms/`: port, fake and `index.ts` picking by config
- `supabase/migrations/20261214002000_offer_accept.sql`: policy `jobs_read_given` (a tech's own active job)
- `supabase/migrations/20261215020300_idempotency_cleanup.sql` (pg_cron only when no `cron` schema) and `scripts/db/supabase-stub.sql`: stubbing a Supabase schema plain Postgres lacks
- `specs/2026-12-14-1150-create-job-screen` (`listJobTypes`): `signed_in` + `assertMember` with a live definer check
- Supabase Storage API: `POST /storage/v1/object/upload/sign/{bucket}/{path}`, `POST /storage/v1/object/sign/{bucket}/{path}`; bucket `file_size_limit` and `allowed_mime_types`
