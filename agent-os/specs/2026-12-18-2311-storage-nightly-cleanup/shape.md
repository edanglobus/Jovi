# Shape: Storage cleanup each night (B174)

## Why

Storage must stay inside the plan quota (scale-1000.md, B174 row): `exports` are kept 7 days,
`imports` 30 days (product spec 8, bucket table), a deleted file is restorable 30 days (product
spec 8.5, "soft delete with 30-day restore"), and a file with no `files.attachments` row can
never be read. A deleted receipt's photo goes after the same 30-day undo window; a kept
receipt's photo stays as long as the receipt (Edan's answer on #406, 2026-12-20). Files are deleted through the Storage API, never by deleting `storage.objects`
rows (scale-1000.md rules). Work runs on the B172 queue; no new service, no API route.

## Flow

1. **pg_cron** `clean-storage`, daily `29 5 * * *` UTC (US night; away from minute 17, `*/10`,
   03:41 and 04:53) runs `files.enqueue_storage_cleanup()`: one `platform.queue` row per live
   business, kind `files.clean_storage`, payload `{}` (ids only: the row has `business_id`),
   `requested_by` null (system work). A business that already has a waiting
   `files.clean_storage` row gets no second one (two nights never pile up)
2. **No `platform.queue_kinds` row** for the kind: `platform.enqueue` refuses a kind with no row,
   so no caller can add it; `claim_queue` checks rights only when `requested_by` is set
3. **Handler** (files module, `queueHandler`, wired into `createQueueWorker` handlers in
   `app.ts`) asks the database for the business's stale files, removes them through the storage
   port in batches of 100 paths, then marks removed attachment rows. Idempotent: a second run
   finds nothing (gone objects leave `storage.objects`; marked rows are skipped)

## Database (20261220174xxx)

- `20261220174000_storage_cleanup_column.sql`: `files.attachments.file_removed_at timestamptz`
  (null until the cleanup removed the file), `audit.columns` row (not personal)
- `20261220174100_storage_cleanup_indexes.sql`: partial index
  `(business_id, deleted_at) where deleted_at is not null and file_removed_at is null`
- `20261220174200_storage_cleanup.sql`:
  - `files.stale_files(business uuid, max integer)` definer, granted to `jovi_api` only: answers
    up to `max` rows `{bucket, path, attachment_id|null}`, oldest first, of
    - `exports` objects under `business_id/` created more than 7 days ago
    - `imports` objects under `business_id/` created more than 30 days ago
    - `job-media` and `receipts` attachment rows of the business with `deleted_at` more than 30
      days ago and `file_removed_at` null (the row's `storage_path`, whether or not the object
      exists). A kept (not deleted) receipt is never answered; a `receipts` object with no row is
      never answered either
    - `job-media` objects under `business_id/` with no `files.attachments` row of that path
      (any state, deleted or not), created more than 1 day ago (grace: technical safety only;
      the row is always written before the upload link, so none is mid-upload)
  - `files.mark_files_removed(business uuid, ids uuid[])` definer, `jovi_api` only: sets
    `file_removed_at = now()` on rows of that business that are deleted past the window and not
    yet marked; answers the count
  - `files.enqueue_storage_cleanup()` not definer, no grant (cron runs it as owner); answers the
    number of rows added
  - `cron.schedule('clean-storage', '29 5 * * *', 'select files.enqueue_storage_cleanup()')`
- Does **not** change `platform.clean_outbox_and_queue` (B248); done rows are deleted by it
  after 7 days like any queue row

## Storage port (define in the port, fake and adapter)

- `StorageRemover.remove({ bucket, paths, signal? }): Promise<void>`, a port of its own
  (`createStorageRemover(config)`), so request-path code (`FileStorage`) never holds a delete
  with the secret key; only `createStorageCleanup` gets it. Deletes up to 100 paths; a path that
  is not there is fine (idempotent)
- Fake: records `{ op: "remove", bucket, paths }`; honours `fail` like the sign calls
- Supabase adapter: `DELETE {url}/storage/v1/object/{bucket}` with body `{ prefixes: paths }`,
  `apikey` = `SUPABASE_SECRET_KEY` (sb_secret_, already in config for auth admin; the user
  token can't delete other people's files). No secret key: `remove` throws
  `StorageUnavailable("remove")`. Same error mapping as sign (400/401/403/404 refused, else
  unavailable); never logs a path, key or body
- Unavailable adapter: `remove` throws `StorageUnavailable`. The handler calls `remove` only
  when there is something to remove, so an empty business never fails
- No hosted call in any test; `STORAGE_PROVIDER=supabase` on dev is B203

## Handler

`files.clean_storage` (`application/clean-storage.ts`, port `StaleFiles` in `ports.ts`, repo in
`adapters/db`): loop: read up to 100 stale rows; none: done; group by bucket, `remove`, then
`mark_files_removed` for the attachment ids. Before `remove`, drop (count as `skipped`, log no
path) any file not under `<businessId>/`, and any file not in `exports`, `imports`, `job-media`
unless it is a `receipts` file with its deleted row's attachment id. When
`signal` aborts, throw (`signal.throwIfAborted()`) so the queue retries the item instead of
marking it done. Logs counts per bucket only, never a path. A storage error throws (queue retries, parks
after 5 tries and reports).

## Risks

- `storage.objects` has no index we own on `created_at`; the reads use its unique
  `(bucket_id, name)` with a `business_id/` prefix. Fine at pilot size; revisit with B173 load
- Receipt photos: removed only for receipts deleted more than 30 days ago (Edan on #406); the
  row stays, marked `file_removed_at`. A kept receipt's photo is never answered by the database
  and never passes the handler's guard without a deleted row
