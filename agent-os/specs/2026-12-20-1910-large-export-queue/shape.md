# Shape: large Excel exports on the queue (B173)

## Scope

Backlog B173 (scale-1000.md, from B27). Product spec F12: "Export built server-side with ExcelJS
as a background job, saved to Storage, delivered as a short-lived signed link"; product spec 8:
the private `exports` bucket keeps files 7 days (B174 deletes them). Today `exportJobs` (B27)
builds the whole file inside the request and answers it base64, up to `EXPORT_MAX_JOBS`.

This slice: API, database and shared contract only. A big job-list export is built by a queue
item, saved to `exports`, and the person who asked gets a center notification (and a push); the
link is minted when they open it. Small exports stay instant on the unchanged `exportJobs`.

## Flow

```
POST /v1/exports/jobs/queue (export.run, body: id + filters with businessId)
  -> count as the caller (searchJobs, limit 1: totals)  > EXPORT_MAX_JOBS: 422
  -> analytics.start_jobs_export(business, id, filters, jobs) (jovi_api, asCaller, one tx):
       live export.run, insert analytics.exports 'building', platform.enqueue
       ('analytics.export_jobs', {exportId})                       -> 202 { export }
worker -> analytics handler buildJobsExport(item)   (claim_queue re-checks export.run, B225)
  -> analytics.export_to_build(business, export) (asSystem): requested_by, filters, state
  -> readList + time zones + audit.record_queued_jobs_export(business, export, jobs) AS THE
     REQUESTER (asCaller; keyed on the export id, so a retry keeps one row), same sheets as
     exportJobs (one shared builder, no copy). Requester left the business (time zone
     not_found) or list past EXPORT_MAX_JOBS: analytics.fail_export (asSystem), no file
  -> StorageWriter.put(exports, '<business_id>/<export_id>.xlsx', upsert) (secret key)
  -> analytics.finish_export(business, export, size) (asSystem, one tx): 'ready', ready_at,
     filters cleared, messaging.notify_export_ready(business, requested_by, export); past
     EXPORT_GIVE_UP_MINUTES (a late retry): 'failed' instead, no notice
       -> center row 'export_ready' with export_id + NotificationSaved outbox row (push)
GET /v1/exports/{exportId}?businessId= (export.run, own exports only)
  -> analytics.read_export(business, export) (asCaller) -> state; when ready and not expired,
     FileStorage.signRead (caller's token, 300 s; Storage RLS analytics.may_read_export)
```

## Size threshold (decision, reversible)

The reference docs name no number. `EXPORT_INSTANT_MAX_JOBS = 2_000` in
`packages/shared/src/contract/analytics.ts`, next to `EXPORT_MAX_JOBS` (10,000, unchanged):
clients send a list whose totals are above it to the queue route, else to `exportJobs`. The
queue route accepts any count up to `EXPORT_MAX_JOBS` (the client already knows the count from
the list totals). `exportJobs` keeps its 10,000 limit until the screens use the queue route
(backward compatible for today's phone and web builds); lowering it to
`EXPORT_INSTANT_MAX_JOBS` is the last step of the follow-up UI rows.

## Contract (`packages/shared/src/contract/analytics.ts`, tag `analytics`)

Shared shape `savedExportSchema`: `{ id, businessId, state, jobs, createdAt, readyAt | null,
expiresAt | null }`, `state` one of `savedExportStates = ["building", "ready", "failed",
"expired"]`.

| Method, path                  | id                | Access       | Answer                                             |
| ----------------------------- | ----------------- | ------------ | -------------------------------------------------- |
| `POST /v1/exports/jobs/queue` | `queueJobsExport` | `export.run` | 202 `{ export }`                                   |
| `GET /v1/exports/{exportId}`  | `getExport`       | `export.run` | 200 `{ export, link: { url, expiresAt } \| null }` |

- Queue body: `id` (uuid, made on the device, product spec 8) plus the `jobFiltersSchema`
  fields with `businessId` **required** (the file lives under one business's folder), through
  `checkJobFilters`. Errors: 400 `validation_failed` (a filter wrong, businessId missing), 403
  `permission_denied`, 404 `not_found` (not in the business), 409 `export_id_taken` (the id
  exists with another body, business or person), 422 `export_too_large` (more than
  `EXPORT_MAX_JOBS`), 429 `too_many_exports` (the person already has `EXPORT_MAX_BUILDING` = 3
  exports `building` in the business). The same id with the same body again answers the same
  202 and queues nothing (safe retry; the device id does what an `Idempotency-Key` would)
- Get query: `businessId`. Errors: 400 `validation_failed`, 403 `permission_denied`, 404
  `not_found` (no such export, or someone else's: only the requester reads it; also when Storage
  refuses the sign), 503 `storage_unavailable`. `link` is set only when `state = ready`; 300 s,
  like attachment links
- `state` is derived when read: `expired` once `ready_at + EXPORT_KEEP_DAYS` (7) passed (B174
  removes the file); `failed` when the row says so, or when it is still `building`
  `EXPORT_GIVE_UP_MINUTES` (60) after `created_at` (the queue parked or dropped the item)
- Spec commit: contract only. `test-writer` adds both routes to `routes.ts` and runs
  `pnpm contract` (drift test)
- Messaging contract: `listedNotificationSchema` gets `exportId: z.uuid().nullable()` ("The
  export a tap opens; null when it is not about one"); `notificationAudience` gets
  `export_ready: "owner"`, also in `noSwitchNotificationCategories` (the person asked for it:
  no switch, never in the settings list)

## Database (new migrations after `20261220190000`; lock rules of `database/migrations.md`)

1. `20261220204000_saved_exports.sql`: table `analytics.exports`: `id uuid` (device),
   `business_id`, `requested_by uuid` (FK `identity.users`), `kind text` (`jobs`), `filters
   jsonb null` (personal: search text can hold a phone or a name; cleared on ready or failed),
   `jobs int`, `state text` (`building`, `ready`, `failed`), `storage_path text unique null`,
   `size_bytes int null`, `ready_at`, `failed_at`, `created_at`, `updated_at`, `deleted_at`.
   Indexes `(business_id, requested_by, state)` and `(requested_by)`. RLS on, no policy, no
   table grant; audit trigger, `audit.columns` (`filters` personal)
2. `20261220204010_notification_export.sql` (index and validate in their own migrations if the
   lock rules ask): `messaging.notifications.export_id uuid null`, FK to `analytics.exports`
   `not valid`, index on it
3. `20261220204100_large_export.sql`:
   - `insert into platform.queue_kinds (kind, action) values ('analytics.export_jobs', 'export.run')`
   - `analytics.start_jobs_export(business, id, filters jsonb, jobs int) returns jsonb` (definer,
     `jovi_api`, asCaller): live `platform.can(business, 'export.run')` else 42501; answers
     `taken`, `too_many` or `started` (the row; same row again for the same id and body); insert
     and `platform.enqueue` in one transaction
   - `analytics.export_to_build(business, export) returns jsonb` (definer, `jovi_api`, asSystem):
     `not_found`, or `{state, requested_by, filters, jobs}`
   - `analytics.finish_export(business, export, size_bytes int) returns jsonb` (definer,
     `jovi_api`, asSystem): a `building` row becomes `ready` (path `<business>/<export>.xlsx`),
     filters cleared, calls `messaging.notify_export_ready`; already `ready`: same answer, no
     second notice; still `building` past 60 minutes (`EXPORT_GIVE_UP_MINUTES`, the API already
     shows `failed`): `failed`, no notice (LE38)
   - `audit.record_queued_jobs_export(business, export, jobs int) returns uuid` (definer,
     `jovi_api`, asCaller as the requester): 42501 unless the caller asked for this building
     export and holds `export.run` now; one `export.run` row per export id (table
     `analytics.exports`, row the export), a second call answers the same row (LE39)
   - `analytics.fail_export(business, export) returns jsonb` (definer, `jovi_api`, asSystem):
     `failed`, `failed_at`, filters cleared (the list grew past `EXPORT_MAX_JOBS` since)
   - `analytics.read_export(business, export) returns jsonb` (definer, `jovi_api`, asCaller):
     only the caller's own row, in a business where they hold `export.run` live; else `not_found`
   - `analytics.may_read_export(bucket text, name text) returns boolean` (definer, granted to
     `authenticated`): a `ready` row of `auth.uid()` with that path, inside 7 days, and the
     caller still holds `export.run`. A `select` policy on `storage.objects` for bucket
     `exports` uses it (B170 left `exports` with no policy for this item). No insert, update or
     delete policy (the API writes with the secret key)
   - `messaging.notify_export_ready(business, recipient, export)` (definer, granted to no one,
     called only by `analytics.finish_export`): one `export_ready` center row with `export_id`,
     push unless quiet hours, `NotificationSaved` outbox row (as B262's notice)
   - `messaging.is_category` adds `export_ready`; the center list function answers `export_id`
4. pgTAP `supabase/tests/large_export.sql`; `business_isolation.sql` gets A and B fixture rows
   and the new definer functions; `schema_rules.sql` covers the table

## API

- `analytics` module: `application/queue-jobs-export.ts`, `get-export.ts`,
  `build-jobs-export.ts` (handler), `queue-kinds.ts` (`defineQueueKind('analytics.export_jobs',
  { schema: z.object({ exportId: z.uuid() }) })`), one shared `jobsExportFile()` used by
  `exportJobs` and the handler (refactor, no behavior change), repo
  `adapters/db/saved-exports.repo.ts`, routes in `adapters/http/export-queue.routes.ts`,
  `analyticsQueueHandlers` from `index.ts`, wired in `app.ts` next to the other handlers
- Handler: idempotent (`ready`: return; the upload is an upsert of the same path; the audit
  row is keyed on the export id); the requester left the business (or the list grew past
  `EXPORT_MAX_JOBS`): the row is marked `failed`, no file; a database
  or storage error throws (queue retries, parks after 5 tries, then the 60 minute rule shows
  `failed`); honours `signal`. Logs exportId, businessId, jobs count and outcome only: never
  filters, names, a path or a url
- Storage integration: new port `StorageWriter.put({ bucket, path, bytes, mimeType, signal })`
  (`createStorageWriter(config)`). Supabase adapter `POST {url}/storage/v1/object/{bucket}/{path}`
  with `x-upsert: true` and the secret key (like `StorageRemover`; a third secret key use,
  in ADR 0015 and `rls.md`, approved by Edan on #515 (2026-12-20): only the export handler gets it, and
  the adapter refuses any bucket but `exports`); fake records `{ op: "put" }`; unavailable adapter throws `StorageUnavailable`
- `messaging`: `pushSaved` gives `export_ready` fixed words (title "Your Excel file is ready",
  body "Open Jovi to download it. It is kept for 7 days.", the 7 from `EXPORT_KEEP_DAYS`), no
  numbers or names. `export_ready` audience is `everyone` (any `export.run` holder may queue)
- `apps/mobile/src/i18n/en.ts`: `notifications.category.export_ready` ("Excel file ready") so the
  center row has a title; the inbox test fixture gets `exportId: null`. No screen change

## Decisions (autopilot, small and reversible)

- 2,000 jobs threshold, 10,000 cap (unchanged), 3 building per person, 60 minute give-up and
  the 300 s link are technical constants, not product rules
- The notice goes to **the person who asked**: the file is built in their scope and only
  `export.run` holders (owner; dispatcher where given) may queue (product spec 8.6). A tech
  keeps the instant route for their own jobs
- The push carries no link: a signed url is a bearer secret and must not pass push vendors, and
  read links live minutes (scale-1000.md). The link is minted on `getExport`: still "a
  short-lived signed link" (F12)
- A large export is for one business (`businessId` required); across businesses the instant
  route stays
- Only the job-list export (B27) moves: settlement, tech pay and compare exports are bounded by
  one settlement or month
- The audit row is written when the file is built ("before the file", as today), as the
  requester, once per export (a queue retry writes no second row)
- Queue payload is `{exportId}` only; filters live in the row and are cleared when done
  (scale-1000.md: queue jobs carry ids, not personal data)
- 202 for a POST that queues slow work: added to `standards/api/http-contract.md`

## Risks

- Orphaned files: B174's `files.stale_files` removes every `exports` object older than 7 days
  by object age, whatever its row says (a file saved for an export that never became ready too)
- A parked or dropped item leaves a `building` row with its filters until `give-up-exports`
  (every 10 minutes) fails it past 60 minutes (LE40), so at most about 70 minutes
- Old app builds that list a notification with category `export_ready` would fail to parse the
  list; only the queue route makes such rows, and no screen calls it until the UI rows land
