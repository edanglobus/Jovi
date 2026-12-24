# Shape: a tech adds a job for a business (B435, API)

Slice of `2026-12-22-2200-tech-web-accounts` (approved by Edan, 2026-12-22): "A tech adds a job for an
owner" and the Undo from "The wrong business picked". A returning customer calls the tech, the tech writes
the job. It belongs to the business, and the tech holds it at once.

**The rule that decides every detail**: nothing the tech can read, now or later, tells them whether the
business already knew this phone. Not even that something was hidden.

## Routes (contract first: `packages/shared/src/contract/jobs.ts`)

| Method | Path                        | Access        | Id           | Answer                              |
| ------ | --------------------------- | ------------- | ------------ | ----------------------------------- |
| POST   | `/v1/own-jobs`              | `job.add_own` | `addOwnJob`  | 201 `{ job }`, with no `customerId` |
| POST   | `/v1/own-jobs/{jobId}/undo` | `job.add_own` | `undoOwnJob` | 200 `{ jobId }`                     |

- **addOwnJob input**: createJob's body without `leadSource`, `urgent` and `durationMinutes` (not on the form)
- **addOwnJob errors**: 400 `validation_failed` as createJob; 404 `not_found` (not in the business); 409
  `open_job_exists` (only the caller's own open jobs); 409 `job_id_taken`; 403 when the business turned the
  tech off after the token
- **undoOwnJob errors**: 404 `not_found` (not a job they added); 409 `undo_too_late`
- `suggestAddresses` and `resolveAddress` take `job.create` **or** `job.add_own`, same limits. A route's
  `access` may then be a list, "any one of these": `RouteAccess`, the gate, `openapi.ts`, and `assertCan` takes
  several keys. The answers hold Google's data only, nothing of the business
- `listNotifications` rows gain `addedJob: { techName, startsAt, customerHasOpenJob } | null` and the category
  `job_added` (for owners, with its own switch). Words for it in both `en.ts` files and `push/words.ts`
- In the contract now: both routes, not in `jobRoutes` yet. `test-writer` adds them, the list access and the
  notice fields, and runs `pnpm contract`

## Adding

- **Action** `job.add_own`: the technician role, in old and new businesses; the owner holds it as every action.
  `job.create` stays as it is. Checked live in the database
- One SQL function, `jobs.add_own_job`, one transaction, only ever for the caller (no tech argument): job
  (status `accepted`, tech, `accepted_at`, `created_by`), its one timeline event, place, customer, what was
  typed, and the owner's notice. No offer. `created_by` and that event say who added it
- Takes `dispatch.lock_tech_time`, so an owner's assign at the same moment sees the job. An overlap is allowed
  and not warned (#243). Split: untouched, the close computes it as for any job
- **Reused**: `createJob`'s use case steps (custom fields, blank fields, place lookup, one paid lookup per pick);
  in SQL the id lock, phone lock, past time and job type checks move to helpers both functions call. The five
  doors before the save (`check_job_create`, `job_id_state`, `remember_pick`, `picked_place`,
  `job_type_for_job`) accept either action through one helper. `save_place` and `save_for_job` stay owner only:
  the new function calls ungranted inner parts
- **Same id again**: the saved job, while the tech holds it or closed it (hidden after close, as any job). Undone,
  given back or given to someone else: `job_id_taken`, so a late retry never makes the job again and never shows
  who has it now

## The customer

- `customers.fill_for_job` (granted to no one): same phone joins; name, last address and email are written only
  where empty. It answers inside SQL only what it made or filled
- **`jobs.tech_adds`**, one row per added job: `business_id`, `job_id`, `added_by`, the typed `customer_name`,
  `customer_address` (the owner may edit the job's) and `customer_email`, `customer_made`, `filled` (which fields),
  `customer_had_open_job`, `undone_at`. No `deleted_at`: an undone add keeps its row, so its id is never used
  again. RLS on, no grant or policy for people: only definer functions read it. Name, address and email are
  personal: in `audit.columns`, and wiped by `jobs.erase_customer_details`

### What the tech reads on a job they added

One helper gives the contact; every read below uses it. It applies to the caller who added the job and lacks
`customer.view`. Other techs and the owner read as today.

| Read                                      | Today it would leak          | Now                                           |
| ----------------------------------------- | ---------------------------- | --------------------------------------------- |
| `getJobWork`, `acceptOffer` (given again) | saved name, saved email      | typed name and email, null when not typed     |
| `searchJobs` rows                         | saved name                   | typed name                                    |
| `searchJobs` term                         | a hit on the saved name      | matches the typed name, phone, address, notes |
| `customerId` in every job answer and row  | same id before and after     | the empty UUID (all zeros); filter finds none |
| Estimate and invoice send                 | sent, or `no_customer_email` | `no_customer_email` when no email was typed   |
| Invoice `billTo` while open               | saved name                   | typed name                                    |
| Invoice PDF link while open               | saved name in the file       | 404, as after close                           |

- The email itself still goes to the business's saved address with the saved name: the customer is the owner's
- **Email typed at close**: on a job they added it fills only an empty email, and counts as typed. On a job the
  owner sent, the same since B496. Otherwise adding a job would let a tech change any customer's email
- After close everything hides as in B433
- The RLS policy `jobs_read_given` leaves out a job the caller made: the row has the real `customer_id`

## Undo and the owner's notice

- The parent spec lists Undo in the B435 to B438 lines and no other row has its API, so it is here
- The app shows Undo for 10 seconds. The API takes it until 20 seconds after the save, for slow networks. The
  notice is planned for that same second, so both never happen. Clock: the database's
- **Notice**: queue kind `messaging.job_added` (`messaging.plan_job_added`, as the stuck alert), run at + 20 s. It
  locks the job, skips one that is gone, and writes one row per person with `job.view_all` except the adder.
  Unique per job and person, so a queue retry adds none. The push shows the title only; the row shows the
  tech, job type, start and "already has an open job". Never the customer
- `customerHasOpenJob`: another open job of that customer at the save, whoever holds it
- **Undo** locks the job, then `jobs.remove_added_job` (inner, granted to no one): soft deletes the job, writes
  address `erased`, clears notes, custom fields, place and the typed name, address and email. The customer: `job_count`
  down by one; deleted (all personal fields wiped) when this job made it and no other job uses it; else each
  field this job filled goes back to empty if nobody changed it since and the owner made no job for them since.
  An email someone saved again since stays (`jobs.keep_saved_email`). The job's files are soft deleted
- **Another add of that customer is left**: an emptied field takes the typed value of the oldest one that has it, and
  joins that row's `filled`, so its own undo clears it. As if the undone add never was: left empty, a new customer
  would answer `no_customer_email` where a known one sends
- **At the same moment**: the undo holds the job, then the customer (`customers.lock_customer`), and only then reads
  who else uses them. A new job or another undo for that phone waits or is seen whole. "Since" goes by job number
- An estimate or invoice made in those seconds: 409 `undo_too_late`, the customer may have it already and
  it holds their name and address
- The job shows on the owner's live pages in those seconds. Only the notice waits

## What later rows get from here

- **B439** calls `remove_added_job` and the add in one transaction, and adds its own rules (until close, no
  estimate or invoice sent). Its "an On the way email was sent" must go by the typed email, not the saved one
- **B438** shows "Added by" from the timeline's first event, and opens the job from the notice
- **B436** counts the 10 seconds itself, and offers businesses with `job.add_own` and without `job.create`

## Inside

- Four migrations: `20261223213000_job_add_own_action.sql` (key and owners), `..213100_notifications_one_added.sql`
  (one notice per job and person), `..213200_tech_adds_reads.sql` (the table and every read) and
  `..213300_tech_adds_job.sql` (tech role, `create_business`, add, undo, notice). Changed functions start from
  their newest text
- API: `application/add-own-job.ts`, `undo-own-job.ts`, `own-jobs.repo.ts`, `own-jobs.routes.ts` in `jobs`; the
  queue handler in `messaging`. New doors go in `architecture.md`
