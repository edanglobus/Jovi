# Acceptance: the owner sees who added a job, a tech sees their own note (B438, B601)

Each line becomes one test with the same words, but the "Real browser" line, checked by hand. "Added job": a tech, Dani Reyes, added it.

## Who added it (`addedByTech`, shared)

- [x] Given a timeline that starts accepted, then it answers that person's name and the time
- [x] Given a job the office made, also one accepted later, then it answers null
- [x] Given an empty timeline, then it answers null

## Owner, web: the job

- [x] Given an added job, when its panel opens, then Details says "Added by" with "Dani Reyes · Today, 2:10 PM" in the business time zone
- [x] Given it was added on another day, then the date shows in place of Today
- [x] Given an added job, then History says "Added by Dani Reyes" and not "Created by"
- [x] Given the person who added it has no name now, then Details says "A tech" and History "Added by a tech"
- [x] Given a job the office made, then there is no "Added by" and History says "Created by"
- [x] Given the owner has no `customer.view`, then "Added by" still shows
- [x] Given an added job that is accepted, then Edit job and Cancel job are there as on any job

## Owner, web: the notice

- [x] Given a `job_added` notice, then its row says "Dani Reyes added a job", and with no name "Job added by a tech"
- [x] Given the customer had another open job, then the row says "This customer already has an open job"; else it does not
- [x] Given the row is pressed, then Jobs opens with that job's panel, the bell's panel closes and the notice is marked read
- [x] Given marking it read fails, then the job still opens
- [x] Given `addedJob` is null, or Jobs shows another business, then the row is no link
      (Since B708 the row of another business is a link to its job there: `2026-12-26-0800-other-business-notices`)
- [x] Given `/jobs?job=<id>` and the list does not hold the job, then its panel opens all the same
- [x] Given that panel is open, when it is closed, another job is opened or a filter is picked, then the URL is `/jobs` and it does not open again
- [x] Given Jobs is open with a filter, when the notice is pressed, then the filter stays
- [x] Given `job` is not an id, or `month`, `view` or `estimates` is there too, then no job opens
- [x] Given that panel is open, when Jobs shows another business, then the URL is `/jobs` and the new business is never asked for the job
- [x] Given the job is gone or can't be read, then a banner says so with Try again, and the list shows
- [x] Real browser, wide and at 393 px: Details and the notice look right, nothing scrolls sideways

## Owner, phone

- [x] Given an added job, when Owner job shows it, then the head says "Added by Dani Reyes · Today 2:10 PM"; with no name "Added by a tech"
- [x] Given a job the office made, then the head has no such line
- [x] Given an added job that is done, then Past job's first history line says "Added by Dani Reyes"
- [x] Given a job accepted from an offer, then Past job still says "Accepted by"

## Tech: their own note (B601)

- [x] Given a tech added a job with a note, when they read it, then `isOwnNote` is true and the phone says "Your note"
- [x] Given the owner changed the note since, then `isOwnNote` is false and the phone says "Note from the office"
- [x] Given the owner changed only the time or the price, then `isOwnNote` is still true
- [x] Given a job the office made, then `isOwnNote` is false
- [x] Given a job Dani added that another tech holds now, when that tech reads it, then `isOwnNote` is false
- [x] Given Dani gave the job back and took it again, then `isOwnNote` is true
- [x] Given a saved copy with no `isOwnNote`, then it still opens and the phone says "Note from the office"

## Permissions

- [x] Given a tech, when they ask for an added job's detail, then 403; its owner in business A asking for business B gets 404
- [x] Given a signed-in person or `jovi_api` at the database, when they call `jobs.is_own_note`, then it is refused
- [x] Given a closed job, or one the tech doesn't hold, then `getJobWork` answers 404 as before

Out of scope: see `shape.md`.
