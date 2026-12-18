# Shape: Edit a job before and after accept (B85)

Source: product spec F1 Behavior ("free edit before accept; edit after accept notifies the tech"),
8.6 table ("Create and assign jobs": owner yes, tech no, so key `job.create`), notification
category `job_changed` (tech, B21). A closed job is not edited here: its amount is fixed with
`correctJobAmount` (B16).

| Method | Path               | Access       | Errors                                                                     |
| ------ | ------------------ | ------------ | -------------------------------------------------------------------------- |
| PATCH  | `/v1/jobs/{jobId}` | `job.create` | 400 `validation_failed`, 403, 404 `not_found`, 409 `illegal_status_change` |

- **Contract**: `editJob` in `packages/shared/src/contract/jobs.ts` (written in the spec phase,
  not yet in the `jobRoutes` list). Body: `businessId` plus at least one of `address`, `jobTypeId` +
  `customFields` (a pair: the screen sends the current type when it edits fields), `scheduledAt`
  (null = now), `urgent`, `quotedPriceCents` (null clears), `leadSource` (null clears), `notes`
  (null or blank clears). Same limits as `createJob`, quoted price at most
  `MAX_QUOTED_PRICE_CENTS` (both routes). Answer 200 `{ job (numbered), techNotified }`
- **Access**: `job.create` and `job.view_all` (the answer is the whole job, same as cancel). The
  business comes from the body; the job must be in it (else 404)
- **Use case** `edit-job.ts`: when `jobTypeId` is sent, read its fields (`jobs.jobTypeFields`,
  exists), drop blank values, check `customFieldProblems` (same as create). Then the repo calls
  the database. `techNotified` true: run `outbox.deliverDue` so the push goes out in the request
  (same as `sendOffers`)
- **DB**: `jobs.edit_job(business, job, changes jsonb)` (security definer, granted to
  `jovi_api`; `changes` holds only the keys sent). Needs `job.create` and `job.view_all`. Locks
  the job row. Answers `edited {job, tech_notified}` | `illegal` (done, canceled) | `not_found`
  (other business, deleted, missing) | `unknown_job_type` | `scheduled_in_past` (only when
  `scheduled_at` changes, 5 minute grace, database clock). Writes only when a value differs, so
  `updated_at` and the audit row move only on a real change
- **Notify**: after a real change in `accepted`, `on_the_way` or `arrived`, when the job's `tech_id` is not the editor, `jobs.edit_job` calls a
  new messaging door `messaging.notify_job_changed(business, job, tech)` (not security
  definer, granted to no app role; it runs as the owner inside `jobs.edit_job`):
  `messaging.record(..., 'job_changed', job)` (honors the tech's setting) and, for a row that
  should push, `messaging.queue_pushes` writes `NotificationSaved` to the outbox in the same
  transaction. The existing `NotificationSaved` listener pushes. One transaction, so a retry or
  crash never notifies twice or loses the row. Why not a `JobChanged` event with a messaging
  listener: listeners get no event id, so a redelivered event would notify twice; the cron
  sweeps already use this pattern (20261215082000)
- **Migration** `20261215103050_edit_job.sql` (reserved). pgTAP `supabase/tests/edit_job.sql`.
  Security definer list in `supabase/tests/business_isolation.sql` gains `jobs.edit_job` only;
  `edit_job.sql` checks that no app role runs `messaging.notify_job_changed`
- **No change** to tables: rows only in `jobs.jobs`, `messaging.notifications`, `platform.outbox`
  (through the existing `messaging.queue_pushes`)
