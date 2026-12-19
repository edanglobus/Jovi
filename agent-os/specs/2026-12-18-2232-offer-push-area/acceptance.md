# Acceptance: Offer push text carries the general area (B208)

Sources: `reference/product-spec.md` F2 ("Push shows job type, general area (city or ZIP),
estimated distance, urgency"), F3 ("No continuous tracking in V0"), F17 (tech: new job offer,
always on; quiet hours); `reference/v0-acceptance.md` F2 ("Before accepting, a tech sees only job
type, city and urgency. Full address and phone never reach the device (checked in the API)"), F17
("Every notification sent also shows in the notification center"). Database lines become pgTAP in
`supabase/tests/offer_push_words.sql`; API lines vitest in
`apps/api/src/modules/messaging/application/{offer-push-text,send}.test.ts`, the repo in
`messaging.routes.db.test.ts` style, the fake in `integrations/push/push.test.ts`.

## Words (database)

- [x] Given an offer for a job with a place that has a city, when offers are notified, then `words` has the job type name, the city as `area` and `urgent`
- [x] Given a place with no city, when offers are notified, then `area` is the ZIP
- [x] Given a job with no place, when offers are notified, then `area` is null
- [x] Given any job, when offers are notified, then `words` has no street, unit, lat, lng, customer or notes
- [x] Given all techs notified already, when offers are notified again, then no new rows are saved and no push goes out (as today)

## Push text (API)

- [x] Given words "Lockout", "Brooklyn", urgent, when the text is built, then the title is "New job offer" and the body "Lockout · Brooklyn · Urgent"
- [x] Given words with no area and not urgent, when the text is built, then the body is "Lockout"
- [x] Given words with area "11215" and not urgent, when the text is built, then the body is "Lockout · 11215"
- [x] Given offers sent to two techs, when messaging handles OffersSent, then each push carries the same title and body
- [x] Given a tech inside quiet hours, when the offer is notified, then the center row is saved and no push goes out (as today)
- [x] Given a NotificationSaved event (other categories), when it is pushed, then `text` is null
- [x] Given a failed offer push, when it is logged and reported, then the log has no title or body
- [x] Given the fake push sender, when a message with text is sent, then `sent` keeps the text

## Permissions

- [x] Given a tech (no `job.assign`), when they call `messaging.notify_offers`, then it is refused and no words are answered (as today)
- [x] Given business B's owner, when they notify offers for business A's job (naming business A: refused; naming business B: nothing saved), then `words` never carries business A's job
- [x] Given the grants, when checked, then `messaging.notify_offers` is still run only by the API role

## Out of scope

- Estimated distance in the push: no tech position at send time (no tracking, Edan 2026-12-18); the offer card shows it (B62). Area-only push waits for Edan to confirm in #396
- Scheduled time in the push (needs the business time zone)
- Push words for the other categories, the Expo adapter, iOS time-sensitive, Android channels (B73)
- Other languages
