# Acceptance: Owner cancel tells techs with an open offer (B219)

Sources: Edan's answer on #294 (2026-12-18, answer 2); backlog B219; B108 Out of scope
(`../2026-12-15-1700-cancel-taken-job/`); `reference/product-spec.md` F17 (tech notices, quiet
hours only urgent, in-app center) and F1 (cancel); B218 pattern. Database lines become pgTAP in
`supabase/tests/cancel_tells_offered.sql`, API lines vitest, app lines `inbox.test.ts`.

## Database

- [x] Given an offered job with open offers to Ann and Dan and a declined offer from Tia, when the owner cancels it, then Ann and Dan each get one `offer_canceled` for the job, Tia gets none, and the answer says 2 were notified
- [x] Given an `offer_canceled` that should push, when the cancel saves it, then one `NotificationSaved` outbox row with its id, user, job and category is written in the same transaction
- [x] Given a tech inside quiet hours and a non-urgent job, when the owner cancels it, then the center row is written and no outbox row; for an urgent job, the outbox row is written
- [x] Given a tech who turned `job_changed` off in that business (B257: `offer_canceled` follows it), when the owner cancels the job, then the cancel succeeds and that tech gets no notification
- [x] Given a taken job with another tech's offer answered taken, when the owner cancels it, then no `offer_canceled` is written and the answer says 0 were notified
- [x] Given an owner who sent the offer to themselves, when they cancel the job, then they get no `offer_canceled`
- [x] Given a tech whose open offer outlived their membership, when the owner cancels the job, then they get no `offer_canceled`
- [x] Given an offered job canceled by the owner, when the same cancel is sent again, then no second `offer_canceled` is written
- [x] Given `messaging.is_category`, when it reads `offer_canceled`, then it is a category
- [x] Given `messaging.notify_offer_canceled`, when its grants are checked, then no role can run it

## API

- [x] Given a cancel answered with offers notified, when the use case runs, then it asks the outbox to deliver once (5 rows) and the answer is unchanged
- [x] Given an offered job with a tech's open offer, when `POST /v1/jobs/{jobId}/cancel` is sent, then the answer is 200 with `techNotified` false and the tech got one push with the job id and category `offer_canceled`
- [x] Given product spec F17, when the categories are read, then `offer_canceled` is a tech category and only `job_offer` is locked

## App

- [x] Given an `offer_canceled` row, when the inbox builds rows, then the title is "Job no longer available"
- [x] Given an `offer_canceled` row, when it is tapped, then it opens the offer screen for the job

## Permissions

- [x] Given owners of business A and B, when A's owner cancels an offered job, then only A's offered techs get `offer_canceled` and B's people get none
- [x] Given a tech with an open offer, when they read their center after the cancel, then the row has no job title

## Out of scope

- Push text (B73); see `shape.md`. Following the `job_changed` switch: done in B257
  (`../2026-12-18-2115-offer-canceled-switch/`)
