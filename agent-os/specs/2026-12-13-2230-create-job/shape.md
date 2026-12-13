# Shape: Create job API (B10)

## Scope

F1: the owner sends a job with phone, address and job type (plus optional name, when, urgent,
quoted price, lead source, notes and the job type's custom fields). The job starts as `new`.
The customer is saved by phone through `customers.save_for_job` (B09) in the same transaction.

## Routes

| Method | Path       | Access       | Errors                                                                                                       |
| ------ | ---------- | ------------ | ------------------------------------------------------------------------------------------------------------ |
| POST   | `/v1/jobs` | `job.create` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 409 `open_job_exists`, 409 `job_id_taken` |

- Body: `id` (made on the device, so a retry is safe), `businessId` (ADR 0010), `phone`,
  `customerName?`, `address`, `jobTypeId`, `scheduledAt?` (UTC; none = now), `urgent`,
  `quotedPriceCents?`, `leadSource?` (`google`, `yelp`, `repeat`, `referral`, `other`), `notes?`,
  `customFields` (key to text, number or yes/no), `allowOpenJob`
- Answer 201: `job` and `customer` (B09 shape). The same id again answers the saved job

## Decisions (autopilot, small and reversible)

- **Open-job warning is a 409 the owner can override**: without `allowOpenJob` a phone with an
  open job (any status but `done` and `canceled`) answers 409 `open_job_exists` with the open job
  ids in `details`; the app shows the warning and sends again with `allowOpenJob: true`. The API
  decides, the app shows (AGENTS.md). The check runs in the same transaction as the insert
- **Retry by id, not an Idempotency-Key**: like create business, the device makes the job id, so
  a retried send answers the saved job and the customer is counted once (B09 asked for this).
  Only the caller's own live job counts as a retry; any other job with the id is `job_id_taken`
- **The answer follows the caller's actions** (security review): the customer only with
  `customer.view` (else `null`), open job ids only with `job.view_all` (else an empty list), so a
  role with only `job.create` learns nothing about other jobs or customers
- **Open-job check locks the phone** in the business, so two sends at once can't both miss it
- **Custom fields are checked in the API** (`jobs/domain/custom-fields.ts`) against the job type's
  field list, read through `jobs.job_type_for_job`. The DB only checks it is a JSON object. A
  bad field is a 400 with `customFields.<key>` so the screen marks it in place
- **Unknown job type is 400** with `jobTypeId` in `details`, not 404: 404 stays for "not in this
  business"
- **Personal in the audit log** (ADR 0011): `address`, `notes`, `custom_fields` (car details,
  gate codes)
- **RLS**: members with `job.view_all` (the owner) read the business's jobs. A tech's own jobs
  come with offers (B13). Writes only through `jobs.create_job`
- **`status`** holds the glossary statuses with a check; only `new` is set now (B14 moves it)

## Out of scope

- See `acceptance.md`
