# Shape: Web job drawer extras from the design (B255)

Owner web (ADR 0016). B157 (#370) built the job drawer's Customer and Timeline cards and left the
rest of the approved frame `design/web/jobs-and-customers/jobs-and-customers-jobs-table-details-open.png`
(`71:1934`, approved 2026-12-13) out. This item adds the parts that have a route or need only a
small read: the "No tech has accepted yet" banner with Resend, the offered techs' names in the
Timeline, the customer **Open** link and the **Choose a tech** footer button.

Sources: product-spec F1 (the job card shows live status, "Sent to 3, waiting"), F2 (owner picks
one tech, several or all; direct assign; no answer alerts the owner), F8 (customer history by
`customer_id`); v0-acceptance F2 (direct assign gives the job with no accept step); 8.6 (who may
assign); the approved designs listed in `references.md`.

## Contract: `getJobDetail` answer grows (no new route)

`GET /v1/jobs/{jobId}?businessId=` (B157) stays the same route, access `job.view_all`. Two
additive answer fields in `jobDetailSchema` (`packages/shared/src/contract/jobs.ts`):

- `customer.id` (uuid): the customer the job belongs to, for the Open link. Same rule as the rest
  of `customer`: only with `customer.view`, `null` once erased
- `openOffers`: `{ techId, techName, sentAt }[]`, the offers still waiting for an answer, of
  techs who can still accept, oldest `sentAt` first, then name. `[]` unless the job is `offered`.
  `techName` is null when the member has no name now

Errors unchanged (400, 403, 404 from B157). No route is added, so `routes.ts` is untouched;
`openapi.yaml` is regenerated with `pnpm contract` by the red step.

Why the schema is not on the branch after the spec phase: making the answer fields required
breaks `job-detail.repo.ts` and the web test fixtures at type level, so the contract edit goes in
with the red tests (`test-writer`), in this shape:

```ts
/** One offer of a job still waiting for an answer, for the owner's job drawer (B255). */
export const jobOpenOfferSchema = z.object({
  techId: z.uuid(),
  techName: z.string().nullable().describe("null when the member has no name now"),
  sentAt: z.iso.datetime(),
});
// jobDetailSchema: customer gets `id: z.uuid()`; new field
// openOffers: z.array(jobOpenOfferSchema), exported with JobOpenOffer from @jovi/shared
```

Routes the web calls, all existing: `sendOffers` (`POST /v1/jobs/{jobId}/offers`, `job.assign`),
`getFreeTechs` (`GET /v1/jobs/{jobId}/free-techs`, `job.assign`), `assignJob`
(`POST /v1/jobs/{jobId}/assign`, `job.assign`, 409 `tech_busy` then `allowOverlap`),
`getCustomer` (`GET /v1/customers/{customerId}`, `customer.view`).

## Database

New migration, `create or replace function jobs.job_detail` (no table change): adds
`customer.id` and `open_offers`. The open offers are read through dispatch's own SQL function, as
the board does with `dispatch.open_offer_tech_ids` (B121): a new `dispatch.open_offers_of(business,
job)` (stable, `search_path = ''`, granted to no one; reads `dispatch.job_offers` where
`answer is null` and the tech is in `identity.accepter_ids`) answers `tech_id`, `sent_at`; names
come from `identity.member_name`. Tables read: `jobs.jobs`, `jobs.job_events`,
`dispatch.job_offers`. The API dispatch module (`apps/api/src/modules/dispatch`) is not touched:
the read sits in the jobs module's existing job detail repo (`job-detail.repo.ts`).

## Web

- **Banner** (top of the drawer body, `Banner` from `features/ui`, info tone), only while the
  job is `offered`: "No tech has accepted yet", then "Offered to 3 techs 4 min ago." (count of
  open offers; "1 tech"; the age from the newest `sentAt`: "just now" under a minute, "N min ago",
  then "N h ago", moved on each minute by `useNow`). With no open offer left: "No offer is waiting
  for an answer." **Resend** shows only with `job.assign`
- **Resend** sends `sendOffers` with no `techIds`: everyone in the business who can accept and is
  free, except the caller (the same as New job's "Send to free techs", B156). Techs already
  offered keep their open offer. Sent: the detail and every `["jobs"]` query read again. 409
  `no_techs`: "No one else can take it right now". 409 `job_not_open`: "This job was already
  taken", and the queries read again. No answer: "Couldn't resend" with Try again. The button is
  off while sending
- **Timeline**: while the job is `offered`, its newest `offered` line reads "Offered to Dani,
  Mike, Carlos" (open offers' names in `openOffers` order; more than 3: "Offered to Dani, Mike,
  Carlos +2"; a null name is left out), and a last grey line "Waiting for accept" with "—" for
  time. Other lines keep the B157 words
- **Customer Open**: a link on the Customer card's title row, only when `customer` is set, to
  `/customers?customer=<id>`. The customers page reads `customer` from the URL search
  (`validateSearch`) and opens that customer's drawer: from the shown page when the customer is
  on it, else from `getCustomer`. Closing the drawer drops `customer` from the URL. A customer
  that is gone (404) shows the page with no drawer and "This customer is no longer available"
- **Choose a tech** (footer, primary), only for a `new` or `offered` job and only with
  `job.assign`. It turns the drawer body into the tech list of the approved Assign tech design
  (`calendar-assign-tech-drawer`), with Back to the job: techs from `getFreeTechs`, free first;
  each row a name, a detail ("Free all day", "Free from 3:10 PM", "4:30–5:30 PM") and a pill
  ("Free", "Overlaps 30 min"); the main button "Pick a tech" (off) then "Assign to Dani".
  Assign sends `assignJob`. Done: back to the job, every `["jobs"]` query reads again. 409
  `tech_busy`: the Tech busy dialog (`calendar-assign-tech-tech-busy`): "Pick another tech"
  (main) or "Assign anyway" (sends `allowOverlap: true`). Other errors: the Assign error banner
  (`calendar-assign-tech-error`) with the same reasons as the calendar, and the list reads again
- Logic in plain files: `features/jobs/offers.ts` (banner, timeline offer words, resend outcome)
  and `features/jobs/assign.ts` (rows, button, busy dialog, error reason; words reuse the
  existing `calendar.assign.*` keys where they read the same). State in `hooks/use-resend.ts`
  and `hooks/use-choose-tech.ts`. The jobs feature imports nothing from `features/calendar`
  (B228 is changing it now)

## Decisions made here (small, reversible)

- **Cancel job is B227**: a cancel needs a reason (product-spec F1, `cancelJob` body), and the
  reason dialog is B227's design `jobs-cancel-job-reason.png`. A button with no dialog behind it
  would do nothing, so B227 adds the Cancel job button and its dialog to this footer together
- Resend = send to free techs (no new route). Pushing again to techs who already have an open
  offer is not what `sendOffers` does today (Out of scope, question for Edan)
- Choose a tech shows for `new` and `offered` only (the design's job is offered). Moving an
  accepted job stays on the calendar (B147, B234)
- The calendar's assign logic is not shared yet, because B228 is changing `features/calendar`;
  moving the shared parts down to `features/ui` is a follow-up row after B228 merges

## Not built

The "2 past jobs · last: Thermostat install, Aug 14" line (not in the B255 row), Cancel job
(B227), full job page (#183), Activity log and Notes tabs (`new-dispatch-edge-cases-web`, own rows).
