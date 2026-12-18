# Acceptance: Phone refreshes the business time zone (B222)

Each line becomes one test with the same words. Tests are written before code.
Sources: `reference/product-spec.md` "Data and ops" (time in UTC shown in the business time
zone); `reference/v0-acceptance.md` "The board shows ... by the business time zone, not the
device's"; B164 spec `2026-12-15-1150-business-time-zone` (a tech gets the new zone at once,
fallback to the phone's zone, else UTC); ADR 0010 (one list, many businesses).

## Freshness (phone)

- [ ] Given the zone was read before, when a screen that shows dates opens again, then the phone asks the route again (the zone is never held as fresh)
- [ ] Given the app was in the back, when it comes to the front on a screen that shows dates, then the phone asks for the zone again, with no restart and no new sign in
- [ ] Given the reread answers a new zone, when job dates show, then they use the new zone without leaving the screen
- [ ] Given the reread fails or the phone is offline, when job dates show, then they keep the last business zone read, not the phone's

## New job (owner)

- [ ] Given the owner opens New job, when the zone was read before, then the When picker asks for it again (not after an hour)
- [ ] Given the app comes back to the front on New job, then the When picker asks for the zone again

## Permissions

- [ ] Given a tech, when the phone rereads the zone, then it uses the member route `getBusinessTimeZone`, never an owner-only route
- [ ] Given a member of businesses A and B, when the phone shows A, then dates use A's zone, never B's (one zone per business id)
- [ ] Given the reread answers 404 not_found (member disabled or business removed), when dates show, then the old business zone is dropped and dates use the phone's zone, else UTC

## Out of scope

- Push of the change, New job's zone source (issue #168), other screens' dates, a phone screen
  to edit the business details, ETag (B179). See `shape.md`
