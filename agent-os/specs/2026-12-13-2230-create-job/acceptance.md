# Acceptance: Create job API (B10)

Sources: `reference/v0-acceptance.md` F1 ("A job cannot be sent without phone, address and job
type. A missing field is marked in place"; "Phones are always stored as E.164"; "If the phone
already has an open job, a warning shows and the owner can still continue"; "Picking a job type
adds its custom fields; a required custom field blocks sending"), `reference/product-spec.md` F1
(fields, `POST /jobs`, job starts as `new`, custom fields per job type), 8.6 (create job: owner
yes, tech no; every table has `business_id` and RLS), ADR 0010 (explicit business on create).
Database lines become pgTAP in `supabase/tests/create_job.sql`; API lines become vitest in
`apps/api/src/modules/jobs/`.

## Custom fields (domain)

- [x] Given a job type with a required field, when the field is missing or blank, then it is marked required at `customFields.<key>`
- [x] Given a job type with an optional field, when it is missing, then the job is valid
- [x] Given a number field, when the value is text, then it is marked as the wrong type
- [x] Given a select field, when the value is not one of its options, then it is marked
- [x] Given a key the job type does not have, when it is sent, then it is marked unknown

## Database

- [x] Given an owner, when they create a job, then it is saved as `new` with the address, job type and custom fields, and its customer is saved by phone with a job count of 1
- [x] Given the same id sent again by the same business, when the job is created, then the saved job comes back as existing and the customer's job count stays 1
- [x] Given an id another business used, when a job is created with it, then the answer is id taken
- [x] Given a job type of another business or a deleted one, when a job is created with it, then the answer is unknown job type
- [x] Given a phone with an open job, when a job is created without allowing it, then the answer is open job with that job's id and nothing is saved
- [x] Given a phone with an open job, when a job is created allowing it, then the job is saved
- [x] Given a phone whose only job is done or canceled, when a job is created, then it is saved with no warning
- [x] Given a tech, when they create a job, then the database rejects it
- [x] Given an owner, when they read a job type for a new job, then they get its fields, and another business's type is not found
- [x] Given someone who creates jobs but sees no jobs, when they send another person's job id or a busy phone, then the answer is id taken or open job with no ids
- [x] Given someone who creates jobs but sees no customers, when they create a job, then the customer comes back null
- [x] Given a customer of another business, when a job is saved with it, then the database rejects it
- [x] Given jobs, when a tech reads the table, then they see none; the owner sees their own business's only
- [x] Given the jobs table, when the audit log is read, then it keeps no address, notes or custom field value
- [x] Given the job functions, when their grants are checked, then the API role runs create job and job type read only

## API

- [x] Given an owner and a valid body, when they post a job, then they get 201 with the job (status `new`) and its customer
- [x] Given a phone typed as "(555) 123-4567", when the job is created, then the customer is saved as "+15551234567"
- [x] Given no phone, no address or no job type, when the job is posted, then the answer is 400 with each missing field in `details`
- [x] Given a required custom field left out, when the job is posted, then the answer is 400 with `customFields.<key>` in `details`
- [x] Given a job type not in the business, when the job is posted, then the answer is 400 with `jobTypeId` in `details`
- [x] Given a phone with an open job, when the job is posted without `allowOpenJob`, then the answer is 409 `open_job_exists` with the open job ids in `details`
- [x] Given a phone with an open job, when the job is posted with `allowOpenJob: true`, then the answer is 201
- [x] Given a negative quoted price, when the job is posted, then the answer is 400 with quotedPriceCents in details
- [x] Given an id another business used, when the job is posted, then the answer is 409 `job_id_taken`
- [x] Given a tech, when they post a job, then the answer is 403
- [x] Given a business the caller is not in, when they post a job in it, then the answer is 404
- [x] Given no token, when a job is posted, then the answer is 401

## Out of scope

- Filling name and last address from the phone: the customers lookup does it (B09)
- Separate unit, gate and parking fields: they go in `address` or `notes` for now; the job
  type's price range is on the job type (B07) for the screen to show (B12)
- A database-permission error (42501 from a stale token) answering 403, not 500 (B58)
- Sending offers, assign and "I'll take it", and the `JobCreated` event (B13 dispatch)
- Editing or canceling a job, and the tech's view of their own jobs (B13, B14, B16)
- Address autocomplete and past addresses (Google Places is a later integration)
- The create job screen and its saved draft (B12)
- Showing the open-job warning while typing the phone, before Send (B12 may ask the API for it)
