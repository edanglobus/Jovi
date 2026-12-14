# Acceptance: Quiet hours and unavailable techs (B75)

Sources: `reference/product-spec.md` F17 ("Quiet hours (only urgent); unavailable tech gets no
offers"; categories per person; `notification_preferences` checked by Messaging),
`reference/v0-acceptance.md` F17 ("Every notification sent also shows in the notification
center") and Security ("A user of business A never gets a row of business B"). Database lines
become pgTAP in `supabase/tests/quiet_hours.sql`; the rest vitest.

## Quiet hours (database)

- [ ] Given quiet hours 22:00-07:00 and a local time, when the window is checked, then 22:00, 23:59 and 06:59 are inside and 07:00 and 21:59 are outside
- [ ] Given quiet hours 13:00-15:00, when the window is checked, then 14:00 is inside and 15:00 and 16:00 are outside
- [ ] Given a tech with quiet hours 22:00-07:00 in a business on America/Los_Angeles, when a non-urgent job offer is notified at 23:30 there, then the center gets the `job_offer` and it is answered with push false
- [ ] Given the same quiet hours, when an urgent job offer is notified at 23:30 there, then it is answered with push true
- [ ] Given the same quiet hours, when a non-urgent job offer is notified at 12:00 there, then it is answered with push true
- [ ] Given a person with no quiet hours, when they are notified at any time, then push is true
- [ ] Given quiet hours in business A only, when the person is notified in business B inside that window, then push is true
- [ ] Given an owner inside quiet hours, when the unanswered offer alert or the job reminder is recorded for a non-urgent job, then the row is written with push false; for an urgent job, push true
- [ ] Given a category turned off and quiet hours, when a notification of it is recorded, then nothing is written (off still wins)
- [ ] Given a member, when they set quiet hours and read them, then they get the same times; set to null, they read null
- [ ] Given start equal to end, when quiet hours are saved, then the database refuses
- [ ] Given a business the caller is not in, when they read or set quiet hours there, then the answer is not found and nothing is saved

## Availability (database)

- [ ] Given a tech with no availability saved, when their availability is read, then it is available
- [ ] Given a tech who turned availability off, when offers go to everyone, then they get none and the other techs do
- [ ] Given an unavailable tech picked by name, when offers are sent, then nothing is sent and the answer names that tech
- [ ] Given every other tech unavailable, when offers go to everyone, then the answer is no techs
- [ ] Given a tech who turned availability on again, when offers go to everyone, then they get one
- [ ] Given a tech unavailable in business A, when business B sends offers to everyone, then they get B's offer
- [ ] Given a tech with an open offer, when they turn availability off, then the offer stays open and they can still accept it
- [ ] Given a caller without `job.accept`, when they set availability, then the database refuses
- [ ] Given a business the caller is not in, when they read or set availability there, then the answer is not found

## Database rules

- [ ] Given signed-in users, when they read `messaging.quiet_hours` and `dispatch.availability` directly, then they see only their own rows and can't write
- [ ] Given quiet hours and availability saved, when the audit log is read, then both changes are there
- [ ] Given the new functions, when their grants are checked, then only the API role runs the API's ones and the helpers are run by no role

## API

- [ ] Given the contract, when the new routes are read, then `getQuietHours` and `setQuietHours` are `GET`/`PUT /v1/quiet-hours` (`signed_in`), and `getAvailability` and `setAvailability` are `GET`/`PUT /v1/availability` (`job.accept`), with the errors in `shape.md`
- [ ] Given a member with no quiet hours, when they get them, then 200 with `quietHours: null`
- [ ] Given a member, when they put `{ start: "22:00", end: "07:00" }`, then 200 with the same; putting null answers null
- [ ] Given a time not `HH:MM` or end equal to start, when quiet hours are put, then 400 `validation_failed`
- [ ] Given a business the caller is not in, when they get or put quiet hours or availability, then 404
- [ ] Given a tech, when they get availability, then 200 with `available: true`; putting false answers false
- [ ] Given a picked tech who is unavailable, when the owner sends offers, then 400 `validation_failed` with path `techIds.<n>`
- [ ] Given everyone else unavailable, when the owner sends offers to everyone, then 409 `no_techs`

## Sending

- [ ] Given offers to two techs where one is in quiet hours and the job is not urgent, when the offer route answers, then only the other tech got a push and both centers hold the notification

## Permissions

- [ ] Given a person without `job.accept`, when they get or put availability, then 403 `permission_denied`
- [ ] Given a person of business A, when they set quiet hours or availability, then nothing changes for business B (covered above, both layers)

## Out of scope

- See `shape.md`
