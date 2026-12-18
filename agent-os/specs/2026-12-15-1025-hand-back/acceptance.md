# Acceptance: Tech hands back an accepted job (B115)

Each line becomes one test with the same words. Tests are written before code.

## Hand back (API and database)

- [ ] Given a tech who accepted a job, when they hand it back with a reason, then they get 204 and the job is `new` with no tech
- [ ] Given a tech on the way to their job, when they hand it back with a reason, then they get 204 and the job is `new` with no tech
- [ ] Given a handed-back job, when the owner reads the board, then it shows as not taken (Unassigned) with no tech
- [ ] Given a handed-back job, when the job's history is read, then it has one event from the old status to `new` by that tech
- [ ] Given a handed-back job, when the office reads the hand-backs, then there is one row with the tech, the trimmed reason and the old status
- [ ] Given a hand-back row, when anyone updates or deletes it, then the database refuses
- [ ] Given a tech who arrived, when they hand the job back, then they get 409 `illegal_status_change` and the job is unchanged
- [ ] Given a done or canceled job, when its tech hands it back, then they get 409 `illegal_status_change`
- [ ] Given a reason that is empty, only spaces or longer than 300 characters, when the tech hands back, then they get 400 `validation_failed` and the job is unchanged
- [ ] Given a hand-back sent with an Idempotency-Key, when the same request is sent again with that key, then it answers 204 and writes no second row, event or notification
- [ ] Given a tech who handed a job back, when they ask for the job's work, then they get 404 (the address and customer are gone)
- [ ] Given a job that came by offer, when its tech hands it back, then their offer reads `handed_back` and accepting it again answers 404
- [ ] Given a handed-back job, when the owner sends it to everyone again, then techs whose offers read `taken` get open offers and a new `job_offer` notification, and the tech who handed it back gets none
- [ ] Given a handed-back job, when the owner assigns it straight to a tech (also the one who gave it back), then it is accepted by that tech
- [ ] Given a hand-back, when it is saved, then no ledger line is written

## Owner notice

- [ ] Given a hand-back, when it is saved, then each person with `job.assign` in the business except the tech gets one `job_handed_back` notification for the job
- [ ] Given an owner who turned `job_handed_back` off, when a tech hands a job back, then the owner gets no notification
- [ ] Given a `job_handed_back` notification that should push, when it is saved, then one `NotificationSaved` outbox row is written in the same transaction
- [ ] Given the notification settings, when an owner reads them, then `job_handed_back` is listed for the owner, on by default, and can be turned off

## Phone (tech)

- [ ] Given a job `accepted` or `on_the_way`, when the job screen shows, then it offers "Give job back"; given `arrived`, or a close or move waiting offline, then it does not
- [ ] Given the hand-back screen, when no reason is chosen and the tech presses give back, then it shows "No reason selected" and sends nothing
- [ ] Given "Something else" with no note, when the tech presses give back, then nothing is sent
- [ ] Given a quick choice and a note, when the tech gives the job back, then the reason sent is the choice's text then ": " then the note
- [ ] Given the send is running, when the screen shows, then it shows the loading state and give back can't be pressed twice
- [ ] Given a 204, when the hand-back finishes, then the tech goes back home and sees "Job given back. The office can send it again."
- [ ] Given a server error, when the hand-back fails, then the screen shows the error state and Try again resends with the same Idempotency-Key
- [ ] Given no connection, when the tech gives back, then the screen shows the offline state and nothing is queued
- [ ] Given a 404 or 409, when the hand-back answers, then the app reads the job again
- [ ] Given a 300-character note, when the screen shows it, then it wraps in full (long content)
- [ ] Given "Keep the job", when the tech presses it, then the screen closes and nothing is sent

## Permissions

- [ ] Given a tech, when they hand back another tech's job in the same business, then they get 404 and the job is unchanged
- [ ] Given an owner who does not hold the job, when they hand it back, then they get 404
- [ ] Given a person in business A, when they hand back a job of business B, then they get 404
- [ ] Given a person without `job.accept`, when they hand back, then they get 403 `permission_denied`
- [ ] Given a direct call to `dispatch.hand_back` without `job.accept`, when it runs, then the database refuses (42501)
- [ ] Given a tech, when they read `dispatch.hand_backs`, then they see only their own rows; an office user with `job.view_all` sees the business's rows; another business sees none

## Out of scope

- The reason on an owner screen (no approved owner design yet)
- Hand-back after arriving; owner takes back (B109); owner cancels after accept (B108)
- Customer email or text on a hand-back; a limit on hand-backs
