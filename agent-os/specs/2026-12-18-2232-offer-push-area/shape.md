# Shape: Offer push text carries the general area (B208, F2, F17)

## Scope

Follow-up of B62 (spec `2026-12-15-1140-offer-area`, "Out of scope": area and distance in the
push text). Source: product-spec F2 "Push shows job type, general area (city or ZIP), estimated
distance, urgency"; v0-acceptance F2 "Before accepting, a tech sees only job type, city and
urgency. Full address and phone never reach the device (checked in the API)".

Today the push port sends only `{ userId, notificationId, category, jobId }` and "the app picks
the words" (B21). A push shown on a locked phone has no app code to run, so the words of an offer
push must leave the API. This item adds them for `job_offer` only:

- title: `New job offer`
- body: job type, then area, then `Urgent` when urgent, joined by `·`
  ("Lockout · Brooklyn · Urgent", "Lockout · 11215", "Lockout")

**Distance is not in the push.** The API has no tech position when it sends: no live tracking
(Edan, 2026-12-18; product-spec F3 "No continuous tracking in V0"), and the B62 distance comes
from one phone reading sent when the tech opens the offer. Honest fallback: the push carries the
area only; the distance shows on the offer card (B62) once the tech opens it. No guessed distance
(for example from the business address): the tech is not there.

## Database (new migration `20261219030000_offer_push_words.sql`, no table change)

- `messaging.notify_offers(business, job)` replaced (`create or replace`, same signature, grants
  and checks). The answer adds `words`: `{ job_type, area, urgent }`, or `null` when the job is
  gone. Read once per call through the existing doors: `jobs.dispatch_view` (type name, urgent)
  and `jobs.offer_place` (area = `city`, else `postal_code`, else null). Never street, unit,
  lat, lng, customer or notes
- No change to `dispatch.*` functions (`dispatch.open_offers_of` is in open PR #390), no change
  to `jobs.*` functions or the jobs module

## API

- `integrations/push/port.ts`: `PushMessage` adds `text: { title: string; body: string } | null`
  (null: the app picks the words, as today). The fake keeps it in `sent`
- `modules/messaging/application/ports.ts`: `PushPort` the same field; `NotificationsRepo
.notifyOffers` answers `{ notifications, words }`
- `modules/messaging/application/offer-push-text.ts` (new, pure):
  `offerPushText(words) -> { title, body }`, parts skipped when missing
- `send.ts`: `notifyOffers` passes the text to every offer push it sends; `pushSaved` and other
  categories pass `text: null`. The text is never logged (`standards/global/logging.md`)
- No route change, no contract change

## Out of scope

- Estimated distance in the push: needs the tech's position at send time, which the system does
  not have (no tracking, Edan 2026-12-18). Shown on the offer card instead (B62); Edan to confirm in #396
- Scheduled time in the push (needs the business time zone in the API); the card shows it
- Words for the other categories (B73 decides with the Expo adapter)
- The Expo adapter, iOS time-sensitive, Android channels (B73, blocked)
- Other languages (the API has English words only, like the customer email)
