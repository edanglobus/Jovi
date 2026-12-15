# Acceptance: Event outbox (B76)

Each line becomes one test with the same words. Tests are written before code.

## Outbox table and functions (pgTAP, `supabase/tests/outbox.sql`)

- [ ] Given an owner of business A, when `platform.add_event` runs for A, then one `waiting` row with 0 attempts is saved
- [ ] Given waiting rows, when `platform.claim_events` runs, then it answers the due rows oldest first, adds one attempt and moves `next_try_at` 60 seconds ahead
- [ ] Given a row claimed a moment ago, when `platform.claim_events` runs again, then that row is not answered
- [ ] Given a row whose `next_try_at` is in the future, when `platform.claim_events` runs, then it is not answered
- [ ] Given a claimed row, when `platform.event_delivered` runs, then the row is `delivered` with `delivered_at` set and is never claimed again
- [ ] Given a claimed row with 3 attempts, when `platform.event_failed` runs, then the error is saved and `next_try_at` is 8 seconds ahead
- [ ] Given a claimed row with 10 attempts, when `platform.event_failed` runs, then the row is `failed` and is never claimed again
- [ ] Given a waiting row, when `platform.event_failed` runs, then it answers the new state
- [ ] Given a row another deliverer already delivered, when a late `platform.event_failed` runs, then the row stays `delivered` and is never claimed again
- [ ] Given a `failed` row, when `platform.event_delivered` runs, then the row stays `failed`
- [ ] Given a payload over 1 KB, when `platform.add_event` runs, then it is refused (ids only)
- [ ] Given `platform.outbox`, when `authenticated` or `jovi_api` selects or inserts directly, then it is refused

## Offer send writes the event (DB API, `dispatch.routes.db.test.ts`)

- [ ] Given an owner sends offers, when the send commits, then one `OffersSent` row for that job and business is in the outbox
- [ ] Given an owner sends offers and the event write fails, when the send runs, then no offer is saved (one transaction)
- [ ] Given a send refused (job not open, bad techs, no techs), when it runs, then no outbox row is written

## Deliverer (module tests with fakes, `platform/outbox.test.ts`)

- [ ] Given a due `OffersSent` row, when the deliverer runs, then the messaging listener gets the event and the row is marked delivered
- [ ] Given a listener that throws, when the deliverer runs, then the row is marked failed with the error and the next row is still delivered
- [ ] Given a row that reached 10 attempts, when it fails again, then the error is reported once to the error reporter
- [ ] Given a late failure on a row another deliverer already delivered, when event_failed answers no state, then nothing is reported
- [ ] Given the claim fails, when the deliverer runs, then it does not throw and the error is reported
- [ ] Given a run is still going, when the timer ticks again, then no second run starts; after stop no run starts

## Offers through the outbox (`messaging/application/send.test.ts`)

- [ ] Given the API stopped after the offer send committed and before delivery, when the deliverer's next run comes, then the techs get their job offer row and push
- [ ] Given the same `OffersSent` delivered twice, when messaging handles it, then each tech gets one job offer row and one push

## Offer route (HTTP, `dispatch.routes.test.ts`)

- [ ] Given delivery fails during the request, when an owner sends offers, then the answer is still 201 with the offers
- [ ] Given saved offers, when they are sent, then the request delivers only a few rows (5); the timer takes the rest (`offers.test.ts`)

## Messaging listener (`messaging` module test)

- [ ] Given saving the center rows fails, when `notifyOffers` runs, then it throws so the outbox retries
- [ ] Given a push fails, when `notifyOffers` runs, then it reports the error and does not throw

## Permissions

- [ ] Given a caller who is not a member of business B, when `platform.add_event` runs for B, then it is refused with 42501
- [ ] Given `anon` or `authenticated`, when they call `platform.claim_events`, `event_delivered` or `event_failed`, then it is refused
- [ ] Given an owner of business A, when they send offers for a job of business B, then they get 404 and no outbox row is written

## Out of scope

- Moving the offer alert sweep and job reminders into pg_cron with outbox rows (B93)
- Other events (JobClosed, OfferExpired and the rest) and their listeners (B72 and later)
- Retrying a failed push or push receipts (B73, real Expo push)
- Deleting old delivered rows: follow-up backlog row for a pg_cron job that deletes delivered rows
  older than a few days (the table grows by one row per event until then)
- A screen or alert for `failed` rows (they are reported to the error reporter)
- Per-listener delivery tracking (one listener per event today)
