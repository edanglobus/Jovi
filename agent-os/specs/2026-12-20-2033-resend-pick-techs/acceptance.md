# Acceptance: Resend to the techs the owner picks (B297)

Sources: Edan's answer on #397 (2026-12-20); approved design `jobs-resend-pick-techs.png`
(`223:12143`); product-spec F2 (owner picks one tech, several or all); B255 spec (banner,
Resend errors). Tests: `supabase/tests/resend_picked_offers.sql` (database),
`dispatch.routes.db.test.ts` (API with the real outbox), `packages/shared` `dispatch.test.ts`
(contract), `features/jobs/resend.test.ts` and `pages/jobs-page.dom.test.tsx` (web).

## Database `dispatch.send_offers` with a tech list

- [ ] Given Dani holds an open offer sent 12 minutes ago, when the owner sends with `techs` [Dani], then the outcome is `sent` and Dani's offer is still open with a new `sent_at` and `sent_by` the owner
- [ ] Given Dani holds an open offer and Carlos has none, when the owner sends with [Dani, Carlos], then Dani's `sent_at` is new and Carlos gets a new open offer
- [ ] Given Dani and Mike hold open offers, when the owner sends with [Dani], then Mike's offer keeps its old `sent_at`
- [ ] Given Dani declined, when the owner sends with [Dani], then Dani's offer stays declined with its old `sent_at`
- [ ] Given Dani holds an open offer, when the owner sends with no list (`techs` null), then Dani's `sent_at` does not change (today's rule)
- [ ] Given Dani's offer `sent_at` is new after a resend, when `messaging.notify_offers` runs, then Dani gets a second `job_offer` row marked push
- [ ] Given a tech of business B, when an owner of A sends A's job with that tech listed, then the outcome is `bad_techs` and no offer of B changes

## Database and API: who declined (#525 default)

- [ ] Given a job offered to Dani, Mike and Carl where Carl declined, when the owner reads `jobs.job_detail`, then `declined_tech_ids` is [Carl]
- [ ] Given an accepted job, when it is read, then `declined_tech_ids` is []
- [ ] Given `dispatch.declined_offers_of`, when jovi_api, authenticated or anon calls it, then it is refused (granted to no one)
- [ ] Given the contract, when `getJobDetail` is read, then its job has `declinedTechIds` (ids) and no route is added
- [ ] Given an offered job where Carl declined, when the owner reads `GET /v1/jobs/{jobId}`, then `declinedTechIds` is [Carl]

## API `POST /v1/jobs/{jobId}/offers`

- [ ] Given Dani holds an open offer, when the owner posts `techIds` [Dani], then 201 answers Dani's offer `open` with a newer `sentAt`, and Dani gets one more push with the job type and area
- [ ] Given Dani holds an open offer and Mike too, when the owner posts `techIds` [Dani], then only Dani gets a push
- [ ] Given the contract, when `sendOffers` is read, then its `techIds` description says a listed tech with an open offer gets it again, and no route is added

## Web Resend to

- [ ] Given an offered job and `job.assign`, when Resend in the banner is pressed, then no call is sent and the drawer shows "Resend to" with "Picked techs get the offer push again"
- [ ] Given open offers to Dani and Mike and free techs Carlos and Sara, when the list shows, then Dani and Mike come first in `openOffers` order, then the rest in free-techs order, and the caller is not listed
- [ ] Given Dani's open offer was sent 12 minutes ago, when her row shows, then it reads "Has the offer · sent 12 min ago"
- [ ] Given Carlos has no offer and no clash, when his row shows, then it reads "Free then · gets a new offer"
- [ ] Given Sara has a job 4:00 to 5:30 PM that meets this job, when her row shows, then it reads "Busy then · 4:00–5:30 PM" and she can be picked
- [ ] Given Carlos declined this job's offer (`declinedTechIds`), when his row shows, then it reads "Declined", its checkbox is off, and it comes after every row that can be picked
- [ ] Given the list just opened, when the footer shows, then nothing is picked and the main button reads "Resend to 0" and is off
- [ ] Given Dani and Carlos are picked, when the footer shows, then the main button reads "Resend to 2"
- [ ] Given Dani and Carlos are picked, when Resend to 2 is pressed, then `sendOffers` is sent once with `techIds` [Dani, Carlos] in row order
- [ ] Given the send answers 201, when it is done, then the drawer shows the job again and every `["jobs"]` query reads again
- [ ] Given the send answers 409 `job_not_open`, when it is done, then the drawer shows the job with "This job was already taken" and the queries read again
- [ ] Given the send answers 400 with `techIds.1`, when it is done, then Carlos's row reads "Can't get offers now", is unpicked and off, Dani stays picked, and the button reads "Resend to 1"
- [ ] Given no answer comes, when it is done, then "Couldn't resend" shows with Try again, and Try again sends the same `techIds`
- [ ] Given the send is in flight, when Resend to N is pressed again, then no second call is sent and the button is off
- [ ] Given the free techs read fails, when the list shows, then an error with Try again shows and Resend to N is off
- [ ] Given Cancel is pressed, when the drawer shows, then it is the job again and nothing was sent

## Permissions

- [ ] Given a member without `job.assign`, when they post `sendOffers` with `techIds`, then 403 and no `sent_at` changes (existing check, covered for the list case)
- [ ] Given an owner without `job.assign` in the web, when the banner shows, then Resend does not show (B255 rule, display only)

## Out of scope

Questions for Edan are marked (Q).

- (Q) A tech who declined earlier: Declined shown, not pickable (default until Edan answers
  #525). The decline stays in the database; re-offering a declined tech is a new product rule
- (Q) The design's banner reads "Offered to Dani and Mike 12 min ago."; this item keeps B255's
  "Offered to 2 techs 12 min ago." (names in the banner are a separate change)
- Which techs start picked: the design shows a picked example, not a default; this item starts
  with none picked
- Resend with no list (New job "Send to free techs", the phone app): unchanged, no re-push
- The phone app's resend, a "Resend to all" shortcut, and any limit on how often a tech can be
  pushed again
