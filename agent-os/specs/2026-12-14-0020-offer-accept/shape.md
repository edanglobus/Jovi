# Shape: Offer and accept (B13)

## Scope

F2: the owner sends a `new` job to one tech, several or all, or gives it straight to one person
(direct assign, also "I'll take it"). A tech with an offer sees only the job type, urgency and
time until they accept. The first to accept wins; the rest get "Job taken". The winner gets the
full job and the customer's name and phone. A disabled tech gets no offers and cannot accept.

## Routes

| Method | Path                       | Access       | Errors                                                                                                |
| ------ | -------------------------- | ------------ | ----------------------------------------------------------------------------------------------------- |
| POST   | `/v1/jobs/{jobId}/offers`  | `job.assign` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 409 `job_not_open`, 409 `no_techs` |
| POST   | `/v1/jobs/{jobId}/assign`  | `job.assign` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 409 `job_not_open`                 |
| GET    | `/v1/jobs/{jobId}/offer`   | `job.accept` | 403 `permission_denied`, 404 `not_found`                                                              |
| POST   | `/v1/jobs/{jobId}/accept`  | `job.accept` | 403 `permission_denied`, 404 `not_found`, 409 `job_taken`                                             |
| POST   | `/v1/jobs/{jobId}/decline` | `job.accept` | 403 `permission_denied`, 404 `not_found`, 409 `offer_answered`                                        |

- Every route names the business (`businessId` in the body, in the query for GET), ADR 0010
- `offers` body: `businessId`, `techIds?` (1-50 ids; leave out to send to everyone who can
  accept). Answer 201: `job` (status `offered`) and `offers` (`techId`, `sentAt`, `state`)
- `assign` body: `businessId`, `techId`. Answer 200: `job` (status `accepted`, `techId` set)
- `offer` answer 200: `offer` = `jobId`, `businessId`, `jobType` (`name`, `icon`), `urgent`,
  `scheduledAt`, `sentAt`, `state` (`open`, `declined`, `accepted`, `taken`). Never the address,
  notes, custom fields or the customer
- `accept` answer 200: `job` (full) and `customer` (`name`, `phone` only, not the B09 shape with
  past jobs and last address). Accepting again answers the same
- `decline` answer 204

## Decisions (autopilot, small and reversible)

- **Offers live in a new `dispatch` schema** (`dispatch.job_offers`: job, tech, sent, answer),
  the dispatch module's own table. It changes `jobs.jobs` only through jobs' door functions
  (`jobs.dispatch_view`, `jobs.mark_offered`, `jobs.give_to`), like `customers.save_for_job`
- **First wins in one UPDATE**: `jobs.give_to` sets `status = 'accepted'` and `tech_id` only
  `where status = 'offered'` (product spec F2). Two accepts at once: the second waits on the row
  lock, re-reads the status and answers taken. Every other open offer turns `taken`
- **"All" means everyone in the business who holds `job.accept`, except the sender**. Roles are
  action lists (8.6), so "tech" is whoever may accept. The owner holds every action, so direct
  assign to oneself is "I'll take it"
- **A listed id that is not an active member with `job.accept` is a 400** at `techIds.<n>` (or
  `techId`): disabled techs, people of other businesses and unknown ids look the same
- **Sending again adds people**: an `offered` job can be sent to more techs; someone who already
  has an offer keeps it (no second push). Sending a job that is accepted, done or canceled is 409
  `job_not_open`
- **Direct assign works on `new` and `offered`** jobs; the person's own open offer turns
  `accepted`, the others `taken`. A job that is not open answers 409 before the tech is checked
- **One lock order**: every dispatch change locks the job row first (`jobs.dispatch_view`), then
  offers, so two accepts, or an assign and an accept, never deadlock (code review)
- **A tech reads a given job only while it is active** (`accepted`, `on_the_way`, `arrived`);
  accepting again after close answers not found. The 24 hours after close come with B25
- **Decline is final for that offer** ("Can't"): it can't be accepted after. 409
  `offer_answered` when it was already answered
- **A disabled tech** fails `platform.can` in the database: their calls answer 403
  (`permission_denied`, B58) and they are never in "all"
- **The tech's job read**: a new RLS policy lets a person read a job given to them (`tech_id`) in
  a business they are active in. The API still reads only through definer functions
- **The answer follows the caller's actions**: accept answers the customer to the winner only
  (8.6 "only on own active job"); `job.assign` answers carry no customer
- **No area (city or ZIP) yet**: jobs keep the address as one text field, and guessing the city
  from it is unsafe. The offer shows job type, urgency and time; the area comes with structured
  addresses (B62)

## Out of scope

- See `acceptance.md`
