# Shape: Upload limits on attachments (B202)

## Scope

B170 (`specs/2026-12-15-1030-storage-base`) lets anyone with `job.update_status` start any number
of files. Each pending row lets its uploader put up to 5 MB (photo) or 10 MB (receipt) in Storage,
and pending rows stay until B174's cleanup. The B170 security review asked for a cap, so one
person (a bug in the outbox, or a stolen token) can't fill Storage or the table. This slice adds
two guards on `POST /v1/attachments` (`startAttachmentUpload`) only:

1. **Start rate per person**: in-memory limiter (`platform/rate-limit.ts`, as B52 and B62)
2. **Pending cap per person**: counted live in `files.start_upload`, per job and per business

## Limits (autopilot, small and reversible; recorded here)

Constants in `apps/api/src/modules/files/application/limits.ts` (API-only rules, like B52's join
limits in identity). Not in handlers, not in SQL: the API passes the caps to the function.

| Constant                     | Value  | Why                                                                                       |
| ---------------------------- | ------ | ----------------------------------------------------------------------------------------- |
| `ATTACHMENT_STARTS_PER_USER` | 60     | A job close is a few photos and a receipt; the outbox re-asks links. 60 is far above it   |
| `ATTACHMENT_START_WINDOW_MS` | 15 min | Same window as B52                                                                        |
| `MAX_PENDING_PER_JOB`        | 20     | Pending (started, not finished) files of one person on one job                            |
| `MAX_PENDING_PER_USER`       | 50     | Pending files of one person in one business, all jobs                                     |
| `PENDING_COUNT_HOURS`        | 24     | Only pending rows started in the last 24 h count, so an abandoned row never locks forever |

Worst case per person before B174 cleans up: 50 pending x 10 MB = 500 MB a day, and 60 starts
in 15 minutes. Fine for a pilot of 2-3 techs; one line each to change.
The 60 starts per 15 minutes is per person across all their businesses (keyed on the user id).

## Rules

- **Order in the start route**: `assertCan` (body business) -> start rate (`hit(userId)`, every
  call counts, same id again too) -> type and size check -> `files.start_upload`. A refused call
  never reaches the database
- **Same id again is never capped**: a pending id the same person already started answers
  `started` (a fresh link) even at the cap, so the offline outbox (B171) can always finish what it
  began. Finished (`ready`) and deleted rows never count
- **Cap in the database** (one round trip, no race): new migration
  `20261215174100_files_upload_limits.sql` drops `files.start_upload` (7 arguments) and creates
  `files.start_upload(business, id, job, kind, mime, size, sha256, max_pending_job integer,
max_pending_user integer, pending_hours integer)`. After the rights check and the same-id
  check, it takes `pg_advisory_xact_lock` on the caller (two parallel starts can't both pass at
  19), counts the caller's `pending`, not deleted rows in the business started in the last
  `pending_hours`, and answers `{ outcome: "too_many_pending", limit: "job" | "user" }` at the
  cap; nothing is inserted. A null or below 1 cap raises (the API always sends them). Grants as
  before (`jovi_api` only, `revoke ... from public`); `business_isolation.sql` gets the new
  signature
- **Index** (own migration `20261215174000_files_pending_index.sql`, `if not exists`):
  `files_attachments_pending_by_uploader on files.attachments (uploaded_by, business_id,
created_at) include (job_id) where state = 'pending' and deleted_at is null`
- **Answers** (contract `startAttachmentUpload` errors, added):
  - 429 `rate_limited` "Too many tries. Try again in a few minutes" (log limit
    `attachment_start_per_user`)
  - 429 `too_many_pending_files` "Finish the files you started first, then try again" (log limit
    `attachment_pending_per_job` or `attachment_pending_per_user`). A separate code, like
    `resend_too_soon`, so the phone knows to finish its outbox rather than wait
- **Logs**: a refused call logs `warn` with the limit name only, never file ids, paths, links or
  tokens

## Routes

No new route. `startAttachmentUpload` (`POST /v1/attachments`) gets the two 429 errors in
`packages/shared/src/contract/files.ts`; `apps/api/openapi.yaml` regenerated. Other files routes
unchanged.

## Decisions

- No new product rule: the source is backlog row B202 (B170 security review) and B170's shape
  (limits are technical defaults in constants). Numbers are technical hygiene, like B52
- Per-instance memory for the rate (N Cloud Run instances = up to N times the rate): fine for a
  hygiene limit; the pending cap is the hard net and lives in the database
- Pending rows older than 24 h don't count and still exist until B174 removes them

## Out of scope

- Cleanup of old pending rows and their files (B174)
- Limits on finish, link and list routes; per-business or per-job totals across people
- Total Storage bytes per business (quota), `Retry-After` header
- A shared store for the rate limiter across instances

## Open question for Edan (not blocking)

- Are 20 pending per job, 50 per person and 60 starts in 15 minutes right? Constants, one line each.
