# Acceptance: Tech job page shows what to know (B369)

Each line becomes one test with the same words. Source: `../2026-12-22-0900-ux-review/acceptance.md`,
section "Tech job page shows what to know (B369)" (approval: see `tasks.md`).

## The rows

- [x] Given a job with a time, notes, custom fields and a quoted price, when its page shows, then there is one row each, in that order, with its label and value
- [x] Given a job with none of them, when its page shows, then there are no rows
- [x] Given a job with only notes, when its page shows, then the note is the only row
- [x] Given a job later today, when its page shows, then the time reads "Today 10:30 AM"
- [x] Given a job on another day, when its page shows, then the time has its date
- [x] Given a time that is today in one zone and tomorrow in another, when its page shows, then the day follows the given zone
- [x] Given custom fields with text, a yes, a no and a number, when its page shows, then they read as saved, "Yes", "No" and plain digits (2008, never 2,008), in the API's order
- [x] Given notes of more than one line, when its page shows, then the value is the whole text as written
- [x] Given a quoted price of 18550 cents, when its page shows, then it reads "$185.50"
- [x] Given a quoted price of 0, when its page shows, then it reads "$0.00"

## Offline and fresh

- [x] Given a job kept offline, when its saved copy is read back, then the same rows show
- [x] Given a job just accepted (its held answer has no custom fields), when its page opens, then the job is read again and the custom fields show
- [x] Given that read finds no network, when the page is open, then the held job and its rows stay
- [x] Given a read is on its way, when a move succeeds first, then the older answer never replaces the new status, and the job is read again
- [x] Given a move succeeded and the read after it finds no network, when it answers the older saved copy, then the moved job stays
- [x] Given nothing is held, when the read finds no network, then the saved copy shows; a fresh answer always shows

## Permissions

- [x] Given an offer that isn't accepted, when its card is built, then it has no price, notes or custom fields, even if an answer carried them
- [x] Given a job that is no longer the tech's (404), when its page is read again, then it shows "gone" and no rows, even with held data

Another tech's job and another business's job stay a 404 from `getJobWork`, tested in the API.

## Seen by eye (screens don't load in vitest)

- [x] On a small phone, and with the largest text size, the whole page scrolls and the next step can be reached
- [x] A 1,000 character note and a 200 character field value wrap inside the card

## Out of scope

- Steps, icons, the job's length, the Where card and one fixed next button (B378)
- Opening the job from the Jobs tab (B368)
- Any API, contract or `@jovi/ui` change
