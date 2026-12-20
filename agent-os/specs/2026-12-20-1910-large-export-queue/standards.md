# Standards for B173

- `api/http-contract.md` (contract first; 202 for queued work, added by this spec; 404 for a row
  the caller may not see), `api/modules.md` (doors: `messaging.notify_export_ready` from
  `analytics.finish_export`; the jobs list only through `searchJobs`), `api/events.md`
  (ids-only payloads: `NotificationSaved`, queue payload `{exportId}`), `api/integrations.md`
  (storage port, fake, no hosted call in tests)
- Queue rules from B172, B200, B224, B225: `defineQueueKind` with a zod schema, a
  `platform.queue_kinds` row (`export.run`), idempotent handler, no payload values in errors,
  `signal` honoured
- `database/migrations.md` (new table, names after `20261220190000`, lock rules for the
  notifications column), `rls.md` (definer functions, `jovi_api` grants, Storage RLS through a
  boolean definer), `audit-and-delete.md` (`audit.columns`, `filters` personal),
  `money-and-time.md` (UTC times)
- ADR 0015 (secret key only in named background ports: `StorageWriter`), ADR 0011 (export audit
  row counts only)
- `security/permissions.md` (action `export.run`, live; requester re-checked at claim),
  `security/input-and-data.md` (no filters, names, paths or urls in logs, errors or pushes)
- `global/encapsulation.md`, `naming.md` ("queue item", "export"), `constants-and-text.md`
  (thresholds named in `@jovi/shared`), `errors.md`, `logging.md`, `reuse.md` (one sheet
  builder for both exports)
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
