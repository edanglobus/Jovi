# Acceptance: Web job drawer extras from the design (B255)

Sources: `reference/product-spec.md` F1 (live status "Sent to 3, waiting"), F2 (pick techs,
direct assign, no answer alerts the owner), F8 (customer history by `customer_id`), 8.6 (who
assigns); `reference/v0-acceptance.md` F2 (direct assign) and F11 (overlap warning); the approved
designs `jobs-and-customers-jobs-table-details-open.png` (`71:1934`) and
`calendar-week-and-assign` (Assign tech drawer, Tech busy, Assign error). Tests:
`job-detail.routes.test.ts` (API), `supabase/tests/job_detail.sql` (database),
`features/jobs/offers.test.ts`, `features/jobs/assign.test.ts`, `pages/jobs-page.dom.test.tsx`,
`features/customers/pages/customers-page.dom.test.tsx` (web).

## API `GET /v1/jobs/{jobId}` (answer grows)

- [ ] Given an offered job with open offers to Dani and Mike, when the owner reads it, then `openOffers` lists both with `techId`, `techName` and `sentAt`, oldest first
- [ ] Given an owner with `customer.view`, when they read a job, then `customer.id` is the job's customer id
- [ ] Given the contract, when `getJobDetail` is read, then its answer schema has `customer.id` and `openOffers` and no new route is listed

## Database `jobs.job_detail`

- [ ] Given a job offered to three techs where one declined, when the owner reads it, then `open_offers` has the two still waiting, oldest `sent_at` first, with their names
- [ ] Given an offered job whose open offer belongs to a tech who can no longer accept, when it is read, then that tech is not in `open_offers`
- [ ] Given an accepted job, when it is read, then `open_offers` is empty
- [ ] Given someone with `job.view_all` but no `customer.view`, when they read a job, then customer is null, so no customer id
- [ ] Given a job of business B, when an owner of A asks with business A, then not_found and no offers are answered
- [ ] Given `dispatch.open_offers_of`, when `jovi_api`, `authenticated` or `anon` calls it, then it is refused (granted to no one)

## Web banner and Resend

- [ ] Given an offered job with 3 open offers, the newest sent 4 minutes ago, when the drawer shows, then the banner reads "No tech has accepted yet" and "Offered to 3 techs 4 min ago."
- [ ] Given one open offer sent 30 seconds ago, when the banner shows, then it reads "Offered to 1 tech just now."
- [ ] Given an offered job with no open offer left, when the banner shows, then it reads "No offer is waiting for an answer."
- [ ] Given a job that is not offered, when the drawer shows, then no banner shows
- [ ] Given an owner without `job.assign`, when the banner shows, then Resend does not show
- [ ] Given Resend is pressed, when the API answers 201, then `sendOffers` was sent with only `businessId` and the detail and jobs list read again
- [ ] Given Resend is pressed, when the API answers 409 `no_techs`, then the banner says "No one else can take it right now"
- [ ] Given Resend is pressed, when the API answers 409 `job_not_open`, then the banner says "This job was already taken" and the detail reads again
- [ ] Given Resend is pressed, when no answer comes, then "Couldn't resend" shows with Try again, and Try again sends the same call
- [ ] Given Resend is sending, when the drawer shows, then Resend is off

## Web timeline offer words

- [ ] Given an offered job with open offers to Dani, Mike and Carlos, when the timeline shows, then the newest offered line reads "Offered to Dani, Mike, Carlos" and a last grey line reads "Waiting for accept" with "—"
- [ ] Given five open offers, when the timeline shows, then the offered line reads "Offered to Dani, Mike, Carlos +2"
- [ ] Given an accepted job, when the timeline shows, then the offered line keeps the B157 words and no "Waiting for accept" line shows

## Web customer Open

- [ ] Given the detail has a customer, when the Customer card shows, then an Open link goes to `/customers?customer=<id>`
- [ ] Given no `customer.view` (customer null), when the Customer card shows, then no Open link shows
- [ ] Given `/customers?customer=<id>` and that customer on the shown page, when the page opens, then that customer's drawer is open
- [ ] Given `/customers?customer=<id>` and the customer not on the shown page, when the page opens, then the drawer opens from `getCustomer`
- [ ] Given `/customers?customer=<id>` and `getCustomer` answers 404, when the page opens, then no drawer opens and "This customer is no longer available" shows
- [ ] Given a customer drawer opened from the URL, when it is closed, then `customer` leaves the URL

## Web Choose a tech

- [ ] Given a new or offered job and `job.assign`, when the drawer shows, then the footer has Choose a tech; an accepted, done or canceled job, or no `job.assign`, has none
- [ ] Given Choose a tech is pressed, when the techs load, then each tech shows name, detail and a "Free" or "Overlaps 30 min" pill, free first, and the main button reads "Pick a tech" and is off
- [ ] Given Dani is picked, when the button shows, then it reads "Assign to Dani", and pressing it sends `assignJob` with Dani's id and no `allowOverlap`
- [ ] Given the assign answers 200, when it is done, then the drawer shows the job again and the jobs list and detail read again
- [ ] Given the assign answers 409 `tech_busy`, when the dialog shows, then it offers "Pick another tech" first and "Assign anyway", and Assign anyway sends `allowOverlap: true`
- [ ] Given the assign answers 409 `job_not_open`, when the list shows, then the Assign error banner gives the calendar's reason and the tech list reads again
- [ ] Given Back is pressed, when the drawer shows, then it is the job again and nothing was sent

## Permissions

- [ ] Given the API, when any caller reads a job, then `job.view_all` is checked live and `customer.view` decides the customer id (the B157 rule, covered above)
- [ ] Given the web, when Resend or Choose a tech is hidden or shown, then it follows `job.assign` only for display; the API checks `job.assign` on every call (existing route tests)

## Out of scope

Questions for Edan are marked (Q).

- Cancel job button and its reason dialog: B227 (design `jobs-cancel-job-reason.png`), added to
  this footer there, since a cancel needs a reason
- (Q) Resend pushing again to techs who already have an open offer (today `sendOffers` keeps
  their offer and does not push again; Resend here reaches free techs not yet offered)
- "2 past jobs · last: Thermostat install, Aug 14" under the Customer title (not in the B255 row)
- Choose a tech for an accepted job (Move): stays on the calendar (B147, B234)
- Sharing the calendar's assign logic with the jobs drawer: a follow-up after B228 merges
- Full job page (#183), Activity log and Notes tabs (own rows)
