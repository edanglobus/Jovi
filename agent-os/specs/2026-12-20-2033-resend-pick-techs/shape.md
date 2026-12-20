# Shape: Resend to the techs the owner picks (B297)

Owner web (ADR 0016). B255 built the job drawer's "No tech has accepted yet" banner with
**Resend**, which sends `sendOffers` with no `techIds`: every free tech not yet offered gets an
offer, and a tech who already holds an open offer keeps it with no new push. Edan (#397,
2026-12-20): the owner picks which techs get it, and the picked techs get the push again, also
those who already hold an open offer. Approved design `jobs-resend-pick-techs.png` (`223:12143`).

## Contract: `sendOffers` (same route, same shape, new words)

`POST /v1/jobs/{jobId}/offers` (`job.assign`), body `{ businessId, techIds? }`, answer 201
`{ job, offers }`, errors unchanged (400 `validation_failed` with `techIds.<n>`, 404
`not_found`, 409 `job_not_open`, 409 `no_techs`). Only the `techIds` description changes:

> Leave out to send to everyone in the business who can accept, except you. Listed: only these
> techs; one who already holds an open offer gets it again (new sentAt and a new push)

No route is added, so `routes.ts` is untouched. `openapi.yaml` is regenerated (`pnpm contract`)
in the spec commit since only a description moves.

## Database

New migration `20261220203300_resend_picked_offers.sql` (sorts after pre-develop's newest
`20261220190000` and PR #510's newest `20261220191200`; #520 and #523 add none):
`create or replace function dispatch.send_offers(uuid, uuid, uuid[])`, same signature, grants
and checks. One change in the upsert: when `techs` is given, a listed tech whose offer is open
(`answer is null`) gets `sent_at = clock_timestamp()` and `sent_by = auth.uid()`. Rows answered
`taken` reopen as today; `declined`, `accepted`, `canceled`, `handed_back` rows stay as they
are. With `techs` null nothing changes (New job's "Send to free techs", the phone app).

Why this is enough for the push: `offers.repo.ts` already writes `OffersSent` on every
`sent`, and `messaging.notify_offers` skips a tech only when a `job_offer` row exists at or
after the open offer's `sent_at` (B115, one notification per sending). A new `sent_at` makes it
save a new center row and push again. No change in `modules/messaging`, the event or the outbox.

Side effects, kept on purpose: the offer's "sent N min ago" and the banner's age start again;
`messaging.alert_unanswered_offers` (newest `sent_at`, once per job) waits again from the
resend, as it already does when Resend reaches a new tech. Tables: `dispatch.job_offers`
(update), read `messaging.notifications` through the unchanged listener.

## API code

None expected: `sendOffers` passes `techIds` through and `offers.repo.ts` parses the same answer.
Tests only (`dispatch.routes.db.test.ts`): a listed tech with an open offer gets a new
`sentAt` and a second `job_offer` push through the real outbox listener.

## Web (`apps/web/src/features/jobs`)

- **Banner Resend** (B255 words kept) no longer sends: it opens the **Resend to** view in the
  drawer, the way Choose a tech replaces the job body. The banner stays on top
- **Resend to** card: title "Resend to", sub "Picked techs get the offer push again". Rows from
  `getFreeTechs` (query `["jobs", "resend-techs", businessId, jobId]`, `gcTime` 0), without
  the caller (the old Resend never offered the caller). Techs holding an open offer first, in
  `openOffers` order, then the rest in `getFreeTechs` order. Each row: checkbox, name, detail:
  - open offer: "Has the offer · sent 12 min ago" (age from its `sentAt`, `useNow`)
  - no clash: "Free then · gets a new offer"
  - clashes: "Busy then · 4:00 to 5:30 PM" (first clash, `rangeText` in the business zone);
    still pickable (design: busy techs can still be picked)
- Nothing is picked at first. Footer: **Cancel** (back to the job, nothing sent) and the main
  button "Resend to N", off with none picked or while sending
- Send: `sendOffers` with `techIds` = picked ids in row order, one call at a time. 201: back to
  the job, every `["jobs"]` query reads again. 409 `job_not_open`: back to the job with the
  B255 "This job was already taken" and a read again. 400 `validation_failed` with `techIds.<n>`:
  nothing was sent; those rows show "Can't get offers now", are unpicked and off; the rest stay
  picked. No answer: "Couldn't resend" with Try again that sends the same picks. 409 `no_techs`
  keeps the B255 words (not expected with a list)
- Words and rules in plain `.ts` (`resend.ts`), the hook `hooks/use-resend.ts` grows the pick
  state, the view in `components/ResendTechs.tsx`; i18n keys under `jobs.resend.*`
