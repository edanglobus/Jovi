# Acceptance: "Job no longer available" follows the "Job changed or canceled" switch (B257)

Sources: backlog B257 (Edan's decision 2026-12-18 on B219's open question); B219 spec
(`../2026-12-18-1900-cancel-tells-offered/`); `reference/product-spec.md` F17. Database lines
become pgTAP in `supabase/tests/offer_canceled_switch.sql`, API lines vitest.

## Database

- [x] Given a tech who turned `job_changed` off in a business, when the owner cancels a job they have an open offer on, then they get no `offer_canceled` and no push
- [x] Given a tech with `job_changed` on, when the owner cancels a job they have an open offer on, then they get one `offer_canceled` for the job
- [x] Given `messaging.set_setting`, when a tech turns `offer_canceled` off, then the database refuses it and nothing is saved
- [x] Given `messaging.settings`, when a row for `offer_canceled` is written directly, then the database refuses it
- [x] Given `messaging.switch_of`, when it reads `offer_canceled`, then it answers `job_changed`, and any other category answers itself
- [x] Given `messaging.switch_of`, when its grants are checked, then only `service_role` runs it

## API

- [x] Given product spec F17 and B257, when the switches are read, then `offer_canceled` follows `job_changed` and has no switch of its own
- [x] Given a signed-in tech, when `GET /v1/notification-settings` is sent, then the answer lists 12 categories and none is `offer_canceled`
- [x] Given a signed-in tech, when `PUT /v1/notification-settings/offer_canceled` is sent, then the answer is 400 `validation_failed` and nothing is saved

## Permissions

- [x] Given Sam turned `job_changed` off in business A only, when owners of A and B each cancel a job Sam has an open offer on, then Sam gets `offer_canceled` from B and not from A

## Out of scope

- Renaming "Job changed or canceled"; see `shape.md`
