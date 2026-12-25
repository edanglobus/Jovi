# Acceptance: the owner sees who added a job, a tech sees their own note (B438, B601)

Each line becomes one test with the same words, but the "Real browser" line, checked by hand. "Added job": a tech, Dani Reyes, added it.

## Who added it (`addedByTech`, shared)

- [ ] Given a timeline that starts accepted, then it answers that person's name and the time
- [ ] Given a job the office made, also one accepted later, then it answers null
- [ ] Given an empty timeline, then it answers null

## Owner, web: the job

- [ ] Given an added job, when its panel opens, then Details says "Added by" with "Dani Reyes · Today, 2:10 PM" in the business time zone
- [ ] Given it was added on another day, then the date shows in place of Today
- [ ] Given an added job, then History says "Added by Dani Reyes" and not "Created by"
- [ ] Given the person who added it has no name now, then Details says "A tech" and History "Added by a tech"
- [ ] Given a job the office made, then there is no "Added by" and History says "Created by"
- [ ] Given the owner has no `customer.view`, then "Added by" still shows
- [ ] Given an added job that is accepted, then Edit job and Cancel job are there as on any job

## Owner, web: the notice

- [ ] Given a `job_added` notice, then its row says "Dani Reyes added a job", and with no name "Job added by a tech"
- [ ] Given the customer had another open job, then the row says "This customer already has an open job"; else it does not
- [ ] Given the row is pressed, then Jobs opens with that job's panel, the bell's panel closes and the notice is marked read
- [ ] Given marking it read fails, then the job still opens
- [ ] Given `addedJob` is null, or Jobs shows another business, then the row is no link
- [ ] Given `/jobs?job=<id>` and the list does not hold the job, then its panel opens all the same
- [ ] Given that panel is open, when it is closed, another job is opened or a filter is picked, then the URL is `/jobs` and it does not open again
- [ ] Given Jobs is open with a filter, when the notice is pressed, then the filter stays
- [ ] Given `job` is not an id, or `month`, `view` or `estimates` is there too, then no job opens
- [ ] Given the job is gone or can't be read, then a banner says so with Try again, and the list shows
- [ ] Real browser, wide and at 393 px: Details and the notice look right, nothing scrolls sideways

## Owner, phone

- [ ] Given an added job, when Owner job shows it, then the head says "Added by Dani Reyes · Today 2:10 PM"; with no name "Added by a tech"
- [ ] Given a job the office made, then the head has no such line
- [ ] Given an added job that is done, then Past job's first history line says "Added by Dani Reyes"
- [ ] Given a job accepted from an offer, then Past job still says "Accepted by"

## Tech: their own note (B601)

- [ ] Given a tech added a job with a note, when they read it, then `isOwnNote` is true and the phone says "Your note"
- [ ] Given the owner changed the note since, then `isOwnNote` is false and the phone says "Note from the office"
- [ ] Given the owner changed only the time or the price, then `isOwnNote` is still true
- [ ] Given a job the office made, then `isOwnNote` is false
- [ ] Given a job Dani added that another tech holds now, when that tech reads it, then `isOwnNote` is false
- [ ] Given Dani gave the job back and took it again, then `isOwnNote` is true
- [ ] Given a saved copy with no `isOwnNote`, then it still opens and the phone says "Note from the office"

## Permissions

- [ ] Given a tech, when they ask for an added job's detail, then 403; its owner in business A asking for business B gets 404
- [ ] Given a signed-in person or `jovi_api` at the database, when they call `jobs.is_own_note`, then it is refused
- [ ] Given a closed job, or one the tech doesn't hold, then `getJobWork` answers 404 as before

Out of scope: see `shape.md`.
