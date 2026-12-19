# Acceptance: Edit a job before and after accept (B85)

Source: product spec F1 Behavior ("free edit before accept; edit after accept notifies the
tech"), 8.6 table ("Create and assign jobs": owner yes, tech no), v0-acceptance (every change is
in the audit log; turning a category off stops it at once). Database lines become pgTAP in
`supabase/tests/edit_job.sql`; API lines become vitest in `apps/api/src/modules/jobs/` and
`packages/shared/src/contract/`.

## Database

- [ ] Given a new job, when someone with `job.create` edits its address, notes and urgent, then those fields are saved, the rest stay, and no notification is written
- [ ] Given an offered job, when it is edited, then the change is saved, its offers stay open, and no offered tech gets a notification
- [ ] Given an accepted job, when the owner edits it, then the change is saved and the job's tech gets one `job_changed` notification for this job, and the answer says `tech_notified` true
- [ ] Given a job on the way or arrived, when the owner edits it, then the job's tech gets one `job_changed` notification
- [ ] Given a taken job whose tech turned `job_changed` off in that business, when it is edited, then the change is saved, no notification is written and `tech_notified` is false
- [ ] Given a taken job, when it is edited and the notification should push, then one `NotificationSaved` outbox row is written in the same transaction; in the tech's quiet hours on a job that is not urgent, the row is saved with no outbox row
- [ ] Given a job the owner holds ("I'll take it"), when the owner edits it, then no notification is written
- [ ] Given a taken job, when an edit sends the values it already has, then nothing is written (no `updated_at` change, no audit row, no notification)
- [ ] Given a job, when it is edited, then the audit log has the changed fields before and after (personal fields, custom fields included, as `changed`, ADR 0011)
- [ ] Given a job, when its job type and custom fields are edited, then both are saved; given a job type of another business or a deleted one, then the answer is `unknown_job_type` and nothing changes
- [ ] Given a job, when `scheduled_at` is set more than 5 minutes in the past, then the answer is `scheduled_in_past` and nothing changes; when the edit leaves an old past time as it is, then it is not refused
- [ ] Given a job, when quoted price, lead source and notes are sent as null, then they are cleared
- [ ] Given a done or canceled job, when it is edited, then the answer is `illegal` and nothing changes
- [ ] Given a job of another business or a deleted job, when it is edited, then the answer is `not_found`
- [ ] Given a tech without `job.create`, when they edit a job, then it is refused (42501)
- [ ] Given someone with `job.create` but not `job.view_all` (a custom role), when they edit, then it is refused (42501), since the answer is the whole job

## API

- [ ] Given a new job, when `PATCH /v1/jobs/{jobId}` is sent with a new address, then the answer is 200 with the numbered job and `techNotified` false
- [ ] Given an accepted job, when it is edited, then the answer has `techNotified` true and the tech's push is sent in the request
- [ ] Given a body with only `businessId`, when it is sent, then the answer is 400 `validation_failed`
- [ ] Given `jobTypeId` without `customFields` (or the other way), when it is sent, then the answer is 400 `validation_failed`
- [ ] Given a quoted price above `MAX_QUOTED_PRICE_CENTS` (also on create), when it is sent, then the answer is 400 with path `quotedPriceCents`, never a 500 from the database integer
- [ ] Given custom fields that break the job type, when they are sent, then the answer is 400 with path `customFields.<key>`; given an unknown job type, 400 with path `jobTypeId`
- [ ] Given a changed `scheduledAt` more than 5 minutes in the past, when it is sent, then the answer is 400 with path `scheduledAt`
- [ ] Given a done or canceled job, when it is edited, then the answer is 409 `illegal_status_change`; given no such job, 404 `not_found`
- [ ] Given a caller without `job.create` or without `job.view_all` in the business, when they edit, then the answer is 403

## Permissions

- `job.create` and `job.view_all` (owner; techs hold neither). The job must be in the business
  named in the body. A tech never edits a job, not even their own (8.6)

## Out of scope

- Changing the phone or customer of a job (customer is keyed by phone; a wrong phone is a new job)
- Changing who the job goes to (reassign, B109) and canceling a taken job (B108)
- Telling offered techs that the offer changed (their offer view reads the new job type, city and
  urgency)
- Moving a sent job reminder or checking calendar overlap when the time changes (B23 rules)
- Updating the customer's saved address from an edited job address
- The edit screen on the phone (mobile lane, needs a design)
