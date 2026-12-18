# Acceptance: Owner cancel tells techs with an open offer (B219)

Sources: Edan's answer on #294 (2026-12-18, answer 2); backlog B219; B108 Out of scope
(`../2026-12-15-1700-cancel-taken-job/`); `reference/product-spec.md` F17 (tech notices, quiet
hours only urgent, in-app center) and F1 (cancel); B218 pattern. Database lines become pgTAP in
`supabase/tests/cancel_tells_offered.sql`, API lines vitest, app lines `inbox.test.ts`.

## Database

- [ ] Given an offered job with open offers to Ann and Dan and a declined offer from Tia, when the owner cancels it, then Ann and Dan each get one `offer_canceled` for the job, Tia gets none, and the answer says 2 were notified
- [ ] Given an `offer_canceled` that should push, when the cancel saves it, then one `NotificationSaved` outbox row with its id, user, job and category is written in the same transaction
- [ ] Given a tech inside quiet hours and a non-urgent job, when the owner cancels it, then the center row is written and no outbox row; for an urgent job, the outbox row is written
- [ ] Given a tech who turned `offer_canceled` off in that business, when the owner cancels the job, then the cancel succeeds and that tech gets no notification
- [ ] Given a taken job with another tech's offer answered taken, when the owner cancels it, then no `offer_canceled` is written and the answer says 0 were notified
- [ ] Given an owner who sent the offer to themselves, when they cancel the job, then they get no `offer_canceled`
- [ ] Given a tech whose open offer outlived their membership, when the owner cancels the job, then they get no `offer_canceled`
- [ ] Given an offered job canceled by the owner, when the same cancel is sent again, then no second `offer_canceled` is written
- [ ] Given `messaging.is_category`, when it reads `offer_canceled`, then it is a category
- [ ] Given `messaging.notify_offer_canceled`, when its grants are checked, then no role can run it

## API

- [ ] Given a cancel answered with offers notified, when the use case runs, then it asks the outbox to deliver once (5 rows) and the answer is unchanged
- [ ] Given an offered job with a tech's open offer, when `POST /v1/jobs/{jobId}/cancel` is sent, then the answer is 200 with `techNotified` false and the tech got one push with the job id and category `offer_canceled`
- [ ] Given product spec F17, when the categories are read, then `offer_canceled` is a tech category and only `job_offer` is locked

## App

- [ ] Given an `offer_canceled` row, when the inbox builds rows, then the title is "Job no longer available"
- [ ] Given an `offer_canceled` row, when it is tapped, then it opens the offer screen for the job

## Permissions

- [ ] Given owners of business A and B, when A's owner cancels an offered job, then only A's offered techs get `offer_canceled` and B's people get none
- [ ] Given a tech with an open offer, when they read their center after the cancel, then the row has no job title

## Out of scope

- Push text (B73); following the `job_changed` switch instead of its own (Edan); see `shape.md`
