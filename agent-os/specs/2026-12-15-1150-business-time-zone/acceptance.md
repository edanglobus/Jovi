# Acceptance: Business time zone readable by every member (B164)

Each line becomes one test with the same words. Tests are written before code.
Sources: `reference/product-spec.md` "Data and ops" ("time in UTC shown in business time zone")
and F8 (customer history); `reference/v0-acceptance.md` "Security and permissions"; ADR 0010;
B25 spec `2026-12-15-0157-customer-history` (job date in the business time zone).

## Route (API)

- [ ] Given an owner, when they ask for their business time zone, then they get 200 with the business's IANA time zone
- [ ] Given a tech of the business, when they ask for the business time zone, then they get 200 with the business's IANA time zone
- [ ] Given the owner changed the time zone, when a tech asks again, then they get the new zone at once (no new token needed)
- [ ] Given a businessId that is not a uuid, when asked, then the answer is 400 validation_failed
- [ ] Given no Bearer token, when asked, then the answer is 401

## Permissions (API)

- [ ] Given a user of business A, when they ask for business B's time zone, then the answer is 404 not_found and no zone
- [ ] Given a tech disabled after their token was made, when they ask with that token, then the answer is 404 not_found (the database checks live)
- [ ] Given a business removed after the token was made, when a member asks, then the answer is 404 not_found
- [ ] Given the database function, when called by authenticated, anon or service_role, then it is refused; only jovi_api may run it

## Phone (customer card)

- [ ] Given a tech opens a customer card, when job dates show, then they use the business time zone from the new route, not the phone's
- [ ] Given the time zone has not loaded or failed, when job dates show, then they use the phone's zone, else UTC

## Out of scope

- New job's time zone source (issue #168), other phone screens' dates, token claims. See `shape.md`
