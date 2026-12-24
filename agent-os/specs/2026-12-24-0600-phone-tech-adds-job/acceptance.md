# Acceptance: phone, a tech adds a job for a business (B436)

Each line becomes one test with the same words. (parent) keeps the words of `../2026-12-22-2200-tech-web-accounts/`. Rules: `shape.md`.
"Works for" is `job.add_own` without `job.create`.

## Way in

- [x] Given a tech who works for a business, then the "+" is there, says "Add a job" and opens `/add-job`
- [x] Given a person with `job.create` in any business, also one who works for another, then the "+" opens New job as today
- [x] Given a person with neither action, then there is no "+"
- [x] Given the root layout, then `add-job` is a sheet, only for someone signed in

## Who is it for

- [x] Given a tech of B and C, then the form asks who the job is for, nothing is picked, and it can't be sent before they pick (parent)
- [x] Given a tech of B only, then the form names B and does not ask (parent)
- [x] Given no business is picked, then there are no job types and the button says "Pick a business first" (parent)
- [x] Given a business is picked, then its name is on the form, the button, the job and the close screen (parent)
- [x] Given a person who owns A and works for B and C, then A is not in the list
- [x] Given a business in the token that the schedule's answer doesn't have, then it is not in the list
- [x] Given a pick, when another business is picked, then phone, name, address, price, notes and email stay, and job type and
      custom fields go
- [x] Given 5:15 PM picked for a business in New York, when one in Los Angeles is picked, then the time is 5:15 PM there
- [x] Given no business is picked, when Later today or Pick a day is pressed, then no picker opens and a line says to pick a business first
- [x] Given the businesses are loading, failed or there is no network, then that part says so with Try again, the other fields still take
      text, and the button is off
- [x] Given a list that loaded with no business, then it says so, not that it couldn't load
- [x] Given no network and a saved schedule, then its businesses show

## The form

- [x] Given the parts, then they are who for, phone, name, address, job type, when, more, in this order; no who gets it, length, source or urgent
- [x] Given an empty phone, address or job type, or a time that passed, when the button is pressed, then nothing is sent and
      each field says why
- [x] Given a filled form, then the body has the picked business, the phone as E.164, the cents, the time in UTC and the picked place, and no
      `leadSource`, `urgent` or `durationMinutes`
- [x] Given Now, then no `scheduledAt` is sent
- [x] Given a full phone number typed, then no customer is looked up, and no name, address, past jobs or "new customer" shows
- [x] Given the form, then `getBoard`, `getFreeTechs` and `lookupCustomer` are never called
- [x] Given the address field, then suggestions are asked for the picked business, and none before a pick

## Saving

- [x] Given the save works, then the draft is gone, the sheet closes once and the bar says "Added for Bright Home Services" with Undo
- [x] Given the button is pressed twice at once, then one job is sent and the sheet closes once
- [x] Given no answer, then "No connection" shows, the draft stays, and pressing again sends the same id
- [x] Given no answer, when the app is closed and opened again, then the draft is there and still sends the same id
- [x] Given this tech holds an open job for that phone, then they are warned and may continue (parent)
- [x] Given the open job warning, when the phone or the business changes, then it goes and `allowOpenJob` is not sent
- [x] Given 400 with a field in More, then More opens and the field has the API's words
- [x] Given 409 `job_id_taken`, then it says the job was saved before, the draft is gone, and no second job is sent
- [x] Given the job was saved or said to be saved before, then "Draft saved" does not show: the draft is gone
- [x] Given any other failure, then the draft stays and the words of the error show

## No answer, then something changed

- [x] Given no answer for B, when a field changes and the button is pressed, then the first job is undone before the new one is sent with a new id
- [x] Given no answer for B, when C is picked and the button is pressed, then the undo goes to B and the job to C
- [x] Given that undo answers 403 or 404, then the new job is sent
- [x] Given that undo answers 409 `undo_too_late`, then nothing more is sent, it says the job was already saved for B, and the draft is gone
- [x] Given that undo has no answer, then nothing more is sent and the draft stays
- [x] Given a 400 or `open_job_exists`, when a field changes, then no undo is sent: nothing was saved
- [x] Given a 500, when a field changes, then the first job is undone before the new one is sent with a new id
- [x] Given a 500 for B, when nothing changes, then the same id is sent again with no undo
- [x] Given a 500 for B, when C is picked, then the undo goes to B and the job to C with a new id
- [x] Given no answer for B, then a 403, when C is picked, then the undo goes to B and the job to C with a new id
- [x] Given no answer, then a 429 or a 400, when a field changes, then the first job is still undone first
- [x] Given the undo is on its way, when a field or the business is changed, then nothing changes: what was pressed is sent
- [x] Given a send that failed, then the fields can be changed again
- [x] Given the undo is on its way, when the tech signs out or is followed by someone else, then the new job is not sent

## Undo

- [x] Given a job was added, then Undo shows for 10 seconds, then the bar goes
- [x] Given Undo is pressed twice, then `undoOwnJob` is sent once, with the job and its business
- [x] Given Undo worked, then the bar says the job was removed, the schedule and Jobs are read again, and the phone's saved copy of the job is gone
- [x] Given Undo worked, when Add a job opens, then what was typed is there with a new id and no business picked (one business: named)
- [x] Given a new draft was started before Undo worked, then it stays
- [x] Given 409 `undo_too_late`, then it says to ask the business to cancel, there is no Undo any more and nothing is read again
- [x] Given Undo had no answer, then it says so and Undo can be pressed again
- [x] Given the bar shows, when the tech signs out or is followed by someone else, then it goes and Undo sends nothing
- [x] Given Undo is on its way, when the tech signs out, then the bar stays gone and nothing typed is kept
- [x] Given an added job, when its bar hides or the person leaves, then what was typed is held no longer
- [x] Given an owner's "Job sent" bar, then its words, its 4 seconds and its Undo are as before

## The draft

- [x] Given a draft, when the sheet closes and opens, then it is back with its pick; a picked business the tech left is not picked any more
- [x] Given only a pick, then "Draft saved" does not show and nothing is kept
- [x] Given sign out, someone else signing in, 24 hours or a deleted account, then the draft is gone from the phone
- [x] Given a New job draft saved by an older build, then it still opens

## Permissions

- [x] Given a tech B turned off, when they add a job for B with an old token, then it says they can't add jobs for B any more, the draft stays, the
      session and the list are read again and the pick is cleared
- [x] Given B refused the tech and only C is left, when the sheet is closed and opened, then C is still not named by itself
- [x] Given a tech, then nothing in the form or the bar says the business knew the customer
- [x] Given a log line, then it has no name, phone, address or notes

## New job stays

- [x] Given an owner, then New job has the same rows, words and request body as before

## Out of scope

- "Wrong business?" and the move (B439), "Added by" (B438), web (B437), an owner's own business in the pick (after the pilot)
- Keeping an add to send later with no network; "Your note" on a job they added; the business's name on Today's rows
- Any API, contract or table change
