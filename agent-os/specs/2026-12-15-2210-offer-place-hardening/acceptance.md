# Acceptance: Offer place hardening (B209)

Sources: B62 spec `agent-os/specs/2026-12-15-1140-offer-area` and its reviews on PR #273
(security-reviewer: "Cap the total per tech and job over the life of the offer (or count in the
DB), not per hour per instance"; backlog B209 from those reviews); `reference/product-spec.md` F2
("general area (city or ZIP), estimated distance"; "Only then the winner sees full address") and
8.6; `reference/v0-acceptance.md` F2 ("Full address and phone never reach the device"). Database
lines become pgTAP in `supabase/tests/offer_place_hardening.sql`; API lines vitest in
`apps/api/src/modules/dispatch`; "Real database" lines `*.db.test.ts` (`pnpm test:db`).

## Distance cap per offer life (database)

- [ ] Given a tech's open offer for a job with a place, when they ask for its point 10 times, then each answer is `found` with the point
- [ ] Given a tech who asked for the point of their open offer 10 times, when they ask again, then `dispatch.offer_point` answers `rate_limited` with no point
- [ ] Given a tech who used all 10 on one offer, when they ask again at any later time (no hour window), then the answer is still `rate_limited`
- [ ] Given a tech who used all 10 on one job, when they ask for another job's point, or another tech asks for this job's point, then the answer is `found` (each offer has its own count)
- [ ] Given a job with no place, when the tech asks for the point, then the answer is `found` with a null point and nothing is counted
- [ ] Given a closed offer (declined, taken, accepted, canceled or handed back), when the tech asks for the point, then the answer is `not_found` and nothing is counted
- [ ] Given an offer that was taken and is sent again (a new `sent_at`), when the tech asks for the point, then the count starts again from 1
- [ ] Given the count table, when its rows are read, then they hold only ids, the offer's `sent_at` and the count (no point, no address)

## Distance cap (API)

- [ ] Given `dispatch.offer_point` answers `rate_limited`, when the tech measures, then the answer is 429 `rate_limited` and the body has no `miles`
- [ ] Given a capped measure, when it is logged, then the log has no lat or lng

## Area once closed

- [ ] Given a tech whose offer was declined, taken, canceled or handed back, when they get the offer, then `area` is null
- [ ] Given a tech who accepted the offer, when they get the offer, then `area` is null (the full job shows the address)
- [ ] Given an open offer for a job with a place, when the tech gets the offer, then `area` is still the city (B62 unchanged)

## Real database (`*.db.test.ts`)

- [ ] Given an owner on a real database, when they create a job with a `place` and send it to a tech, then the tech's offer `area` is the place's city
- [ ] Given that offer, when the tech measures from the job's own point, then `miles` is 0
- [ ] Given a create sent again with the same idempotency key and another `place`, when the tech gets the offer, then `area` is still the first city
- [ ] Given a job with a place, when the owner edits the address with a new `place`, then the tech's offer `area` is the new city
- [ ] Given two API apps on one database, when a tech measures one offer 10 times across both and then once more on either, then the answer is 429 `rate_limited`

## Permissions

- [ ] Given the grants, when checked, then `authenticated` and `jovi_api` cannot read or write `dispatch.offer_measures` (only `dispatch.offer_point` writes it)
- [ ] Given business B's tech, when they ask for business A's offer point, then the call is refused (42501) and A's count does not move
- [ ] Given a role without `job.accept`, when it asks for the point, then the answer is 403 and nothing is counted

## Out of scope

- Area and distance in the push text (B208)
- What the tech sees when the cap is reached: the app already shows the card without distance on any failure (B62 "the distance call fails" line); a message for it is a product question
- Changing the cap number (10 per offer life, matching B62's hourly cap so normal use never meets it) or the 0.5 mi steps
- Moving `notMemberIsNotFound` to `platform/http` (B62 review follow-up)
