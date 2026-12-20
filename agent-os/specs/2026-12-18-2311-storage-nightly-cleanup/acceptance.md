# Acceptance: Storage cleanup each night (B174)

Each line becomes one test with the same words. Tests are written before code.
Sources: scale-1000.md (B174 row, "Rules the rows share"), product-spec 8 (bucket table),
product-spec 8.5 (soft delete with 30-day restore), Edan's answer on #406 (2026-12-20): "When an
owner deletes a receipt, its photo is removed by the nightly clean-up 30 days later (undo window),
like other deleted files. Photos of kept receipts stay as long as the receipt.".

## Nightly queue items

- [ ] Given two live businesses, when `files.enqueue_storage_cleanup()` runs, then each gets one waiting `files.clean_storage` queue row with payload `{}` and no `requested_by`
- [ ] Given a business already has a waiting `files.clean_storage` row, when `files.enqueue_storage_cleanup()` runs again, then no second row is added for it
- [ ] Given the migrations ran, when `cron.job` is read, then `clean-storage` runs `select files.enqueue_storage_cleanup()` daily at `29 5 * * *`
- [ ] Given no `platform.queue_kinds` row for `files.clean_storage`, when an owner enqueues it through the API, then it is refused with forbidden

## What is stale

- [ ] Given an `exports` object of the business created 8 days ago and one created 6 days ago, when `files.stale_files` runs, then only the 8-day-old one is answered
- [ ] Given an `imports` object of the business created 31 days ago and one created 29 days ago, when `files.stale_files` runs, then only the 31-day-old one is answered
- [ ] Given a `job-media` attachment deleted 31 days ago and one deleted 29 days ago, when `files.stale_files` runs, then only the 31-day one is answered, with its attachment id
- [ ] Given a deleted attachment already marked `file_removed_at`, when `files.stale_files` runs, then it is not answered
- [ ] Given a `job-media` object with no attachment row created 2 days ago, one created 1 hour ago, and one whose row is pending, when `files.stale_files` runs, then only the 2-day-old one is answered
- [ ] Given a `receipts` attachment deleted 31 days ago, one deleted 29 days ago, and a kept receipt created 400 days ago, when `files.stale_files` runs, then only the 31-day one is answered, with its attachment id
- [ ] Given a `receipts` object with no row, when `files.stale_files` runs, then it is not answered
- [ ] Given stale files of business B, when `files.stale_files` runs for business A, then none of B's are answered
- [ ] Given more stale files than `max`, when `files.stale_files` runs, then it answers `max` rows, oldest first

## Handler

- [ ] Given stale files in `exports`, `imports` and `job-media`, when the `files.clean_storage` item runs, then the fake storage gets one `remove` per bucket with exactly those paths
- [ ] Given a stale deleted attachment, when the item runs and `remove` succeeds, then its `file_removed_at` is set and an audit row is written
- [ ] Given `remove` fails with `StorageUnavailable`, when the item runs, then no row is marked and the item is retried by the queue
- [ ] Given 250 stale files, when the item runs, then `remove` is called with batches of at most 100 paths and all 250 are removed
- [ ] Given the item already ran, when it runs again, then `remove` is not called
- [ ] Given a business with nothing stale, when the item runs, then `remove` is not called and the item is done
- [ ] Given the item runs, when it logs, then the log holds counts per bucket and no path
- [ ] Given the `signal` aborts after the first batch, when the item runs, then it throws so the queue retries and no further `remove` is called
- [ ] Given a stale file outside `<businessId>/`, a `receipts` file with no deleted row, or a file in another bucket than `exports`, `imports`, `job-media` and `receipts`, when the item runs, then it is never passed to `remove`, not marked, and logged as skipped with no path
- [ ] Given a receipt deleted more than 30 days ago with a photo, when the item runs, then its file is removed from `receipts` and its row is marked

## Storage port

- [ ] Given STORAGE_PROVIDER supabase with a secret key, when the request-path storage is built, then it has no `remove` (only the cleanup's remover does)
- [ ] Given the Supabase adapter with a secret key, when `remove` runs, then it sends `DELETE /storage/v1/object/<bucket>` with `{ prefixes }` and the key as `apikey`
- [ ] Given the Supabase adapter answers 403 or 503, when `remove` runs, then it throws `StorageRefused` or `StorageUnavailable` with no path, key or url in the message
- [ ] Given no `sb_secret_` key, when `remove` runs, then it throws `StorageUnavailable`
- [ ] Given the fake with `fail` set, when `remove` runs, then it throws like the sign calls

## Permissions

- [ ] Given the `authenticated` or `service_role` role, when it calls `files.stale_files`, `files.mark_files_removed` or `files.enqueue_storage_cleanup`, then it is refused
- [ ] Given attachment ids of business B, when `files.mark_files_removed` runs for business A, then no row of B changes
- [ ] Given a receipt deleted 31 days ago, one deleted 29 days ago and a kept one, when `files.mark_files_removed` runs, then only the 31-day receipt is marked and its row stays

## Out of scope

- Kept receipts' photos: they stay as long as the receipt (Edan on #406). A receipt with no
  photo has no `files.attachments` row, so there is nothing to do for it
- The receipt row itself: never deleted, only `file_removed_at` is set (ledger and audit stay
  append-only)
- Files of soft-deleted jobs whose attachment rows are not deleted, and pending rows never
  finished: a later row
- Files of soft-deleted businesses: `files.enqueue_storage_cleanup` queues live businesses only,
  so a soft-deleted business's files are not cleaned here (a later row)
- `STORAGE_PROVIDER=supabase` and the secret key on dev (B203); hosted runs
- Changing `platform.clean_outbox_and_queue` (B248)
