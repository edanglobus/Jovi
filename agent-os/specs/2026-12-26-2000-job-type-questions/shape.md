# Shape: what each job type asks (B750, B751)

Edan, 2026-12-26: "some job types open mandatory fields under them, can we do that the owner decide
what will open from each type? or we will just do a general description?" Both: every job has one
optional description, and the owner decides per job type what is asked and what is required.

## New job (B750)

- All of a type's questions show right under Job type, required or not. An optional one says so.
  Before, the optional ones were under "Add price, notes or source", where nobody looks on a call
- Under them "Description (optional)", on every job. It is the job's `notes`, moved up and renamed:
  same field, same limit, the tech still sees it after they accept
- The packs' vehicle make, model and number of locks are optional now, in businesses made before too,
  so no question stops a job. Other still needs "What is the job?" (Edan's QA, B622): the type says
  nothing by itself. The owner can turn that off (B751)
- The closed part is "Add price, email or source" ("Add price or email" on a tech's Add a job)

## The owner's questions (B751)

- In the job type's sheet (phone) and side panel (web), under the price: "What to ask", a list of
  questions. Each has its words, an answer kind (Text, Number, Yes or no) and Required. Add question,
  Remove. Saved with the sheet's own Save
- `editJobType` and `addJobType` take `fields`, the whole list in order. A saved question keeps its
  key; a new one comes with none and the API makes it from the words
- Jobs keep what they had: changed questions always make a new version of the type (B112), used or
  not, so an old job shows its old questions, and a job on its way checked against the old ones is refused
- At most 10 questions, 60 characters each, no two with the same words
- A question of kind "pick one" (a business may have one from data) is kept and can be renamed, made
  required or removed; making a new one is not in this slice

## Decisions (Claude's, easy to change)

- The approved sheet and panel stay as they are; the questions use their existing inputs and chips.
  Figma gets the two screens after the build (Edan 2026-12-18: make missing designs yourselves)
- Answers are not translated and not in reports: they are for the tech and the office
- The migration writes to the audit log, so a business made before counts as having checked its job types
  in Get started. Accepted: only our own test businesses exist

## Touches

`packages/shared` (new-job, trade-packs, contract/jobs, job-type-rules, job-type-save), `apps/api` jobs
module, `apps/web` new-job and settings, `apps/mobile` new-job and business-settings,
`supabase/migrations`. Tables: data of `jobs.job_types` only
