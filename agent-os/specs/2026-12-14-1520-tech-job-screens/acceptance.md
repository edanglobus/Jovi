# Acceptance: Tech job screens: offer card, accept, status buttons (B15)

Source: `reference/v0-acceptance.md` sections "F2 Offer and dispatch" and "F3 Statuses"
(approved by Edan), product spec F2/F3 ("3 taps max") and the approved designs
`design/mobile/job-offer/` and `design/mobile/job-flow/` (approved 2026-12-13). The app has no
component test runner (vitest, pure TS), so each app line tests the feature logic the screen
calls (`features/tech-job/*.test.ts`). API lines test the route and the database function.

## F2 Offer and accept (v0-acceptance)

- [x] Given an open offer, when the offer card shows, then it shows job type, urgency and time ("Now" or the scheduled time) and never an address or phone
- [x] Given an open offer, when the tech taps Accept job, then the job screen shows the address and the customer's name and phone
- [x] Given someone else accepted first (409 `job_taken`), when the tech taps Accept job, then "Job taken" shows and no job screen opens
- [x] Given an open offer, when the tech taps Pass, then the offer is declined and the tech goes back
- [x] Given an offer that is gone (404), when it opens, then "This offer is no longer open" shows with a way back to Today
- [x] Given an offer that is taken, declined or canceled, when it opens, then "This offer is no longer open" shows with no Accept button; an accepted one opens the job screen

## F3 Status buttons (v0-acceptance, product spec "3 taps max")

- [x] Given an accepted job, when the job screen shows, then the one big button reads "I'm on my way" and moves the job to `on_the_way`
- [x] Given a job on the way, when the job screen shows, then the button reads "I've arrived" and moves it to `arrived`
- [x] Given an arrived job, when the job screen shows, then the button reads "Close job" and is disabled until the close screen (B19)
- [x] Given an offer, when the tech accepts and goes on the way, then it takes 3 taps (offer, accept, on my way)
- [x] Given the server refuses a move (409 `illegal_status_change`), when the answer comes back, then the job is read again and its real status shows

## Work view route

- [x] Given the tech who holds an active job (accepted, on the way, arrived), when they ask `GET /v1/jobs/{jobId}/work?businessId=`, then they get the job, its job type name and icon, and the customer's name and phone
- [x] Given a directly assigned job (no offer), when its tech asks, then they get the same
- [x] Given another tech of the business, a done, canceled or deleted job, an erased customer, or someone not in the business, when they ask, then the answer is 404 `not_found` and no customer data
- [x] Given a person without `job.update_status` in the business, when the database is asked, then it refuses (42501)

## Screen states (`standards/mobile/features.md`)

- [x] Given the offer or job is loading, failed to load, or the phone is offline, when its screen opens, then it shows a loading, retry or offline state
- [x] Given the job stops being the tech's while its screen is open (404 on a reload), when the answer comes back, then the address and phone are no longer shown
- [x] Given the tech's Today tab, when they have job offers, then each shows as a row that opens the offer; with none, an empty state shows

## Out of scope

- GPS point on status moves (B87), city or area and distance (B62), map, offer countdown, Message button and on-the-way SMS (B30), business name, tech cancel (see shape.md)
