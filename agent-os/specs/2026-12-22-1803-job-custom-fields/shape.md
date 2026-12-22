# Shape: Job answers name the custom fields (B367)

`getJobWork` answers custom fields as key to value with no labels, and `getJobDetail` has none at
all. The clients would need `listJobTypes`, which leaves out archived types, to name them.

## The change

Both answers add `customFieldList: [{ key, label, value }]`, only the filled fields, in the job
type's order. `getJobWork` has it next to `job`; `getJobDetail` has it on `job`. Nothing is removed.

One SQL function, `jobs.custom_field_list(saved jobs.jobs)`, reads the job's own type row (an
edited type is a new row, B112). `jobs.work_view` and `jobs.job_detail` call it after their own
access checks.

## Decisions

- A job saved offline by an older phone app has no list: that copy is dropped and read again online
- No field type in the answer: `value` is already text, a number or a boolean, and a choice is saved
  as its own text. A boolean shows as Yes or No; the clients need nothing more to format it
- `false` is an answer, so it is listed. A field with no value is not
- `job_detail` shows the list only when it shows the notes: with `customer.view` and a customer not
  erased, else `[]`. Custom fields can hold what the customer said, like notes
- The 24 h window changes nothing here: `getJobWork` answers active jobs only, so notes and custom
  fields both end at the close
- After Accept the phone has no list until it reads the job (as the email, B133), so it starts as `[]`

## Touches

- `supabase/migrations` (one new file), `packages/shared/src/contract/jobs.ts`,
  `apps/api/src/modules/jobs/adapters/db`, `apps/api/openapi.yaml`
- `apps/mobile/src/features/tech-job/offer.ts` (the empty start), client test data
- Tables: none changed
