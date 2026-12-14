# Acceptance: Owner cancels a job before it is taken (B66)

Source: product spec F1 Behavior ("cancel needs a reason"), 8.6 permission table ("Cancel job":
owner yes, tech no; action `job.cancel`), v0-acceptance (legal status order; every cancel shows in
the audit log). A job that is already taken (accepted and later) is closed as "Customer canceled"
by close (B16); this item covers `new` and `offered` jobs. Database lines become pgTAP in
`supabase/tests/cancel_job.sql`; API lines become vitest in `apps/api/src/modules/jobs/` and
`packages/shared/src/contract/`.

## Database

- [x] Given a new job, when someone with `job.cancel` cancels it with a reason, then its status is `canceled`, the trimmed reason, `closed_at` and `closed_by` are saved, and a status event names them
- [x] Given an offered job with two open offers and one declined, when it is canceled, then the open offers are answered `canceled` and the declined one stays declined
- [x] Given a canceled job, when an offered tech accepts or reads their offer, then accept answers not found and the offer shows state `canceled`
- [x] Given an accepted job, when someone cancels it, then the answer is illegal and nothing changes
- [x] Given a canceled job, when the same cancel is sent again, then the job comes back and no second event is written
- [x] Given a tech without `job.cancel`, when they cancel a job, then it is refused (42501); given a job of another business, then the answer is not found
- [x] Given someone with `job.cancel` but not `job.view_all` (a custom role), when they cancel, then it is refused (42501), since the answer is the whole job
- [x] Given a taken job closed as customer canceled, when it is canceled here, then the answer is illegal (not a retry)
- [x] Given a canceled job, when an offered tech declines it, then the answer is already answered
- [x] Given a cancel, when the audit log is read, then it has the status before and after and the reason as `changed` (ADR 0011)

## API

- [x] Given a new or offered job, when `POST /v1/jobs/{jobId}/cancel` is sent with a reason, then the answer is 200 with the canceled job
- [x] Given a blank reason or one over 300 characters, when it is sent, then the answer is 400 `validation_failed`
- [x] Given a taken job, when it is canceled, then the answer is 409 `illegal_status_change`; given no such job, 404 `not_found`
- [x] Given a caller without `job.cancel` or without `job.view_all` in the business, when they cancel, then the answer is 403

## Permissions

- `job.cancel` and `job.view_all` (owner; techs hold neither). The job must be in the business named in the body

## Out of scope

- Telling offered techs that the job was canceled (push or notification row): B72
- Cancel of a taken job (that is close as "Customer canceled", B16)
- A screen (owner board, B20)
