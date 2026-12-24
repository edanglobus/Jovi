# Acceptance: the phone closes only the caller's own job, one bad entry never drops the others (B572, B573)

Each line becomes one test with the same words. Olive owns the business and works as a tech
(`job.view_all`), Ann and Mike are techs.

## Own id on a close (B572)

- [x] Given Olive's own job, when she closes it as done or as customer canceled, then the body has her id as `techId`
- [x] Given a filled close form, when the split is asked, then the preview body has the caller's id as `techId`
- [x] Given a close with the caller's id and no network, when it is saved and sent later, then the body, with its `techId`, and the key are the same
- [x] Given closes saved by an older build with no `techId`, done and customer canceled, when the phone reads them, then each is sent with the list owner's id and its same key (today's list and the B28 list)
- [x] Given a saved close that has a `techId`, when the phone reads it, then that id stays
- [x] Given a close refused as `validation_failed` whose text needs no cleaning and with no `techId`, when the updated app reads it, then it stays not sent
- [x] Given a refused close with no `techId`, when a round runs, then it is not sent again

## The refusal comes back (B572)

- [x] Given a saved close, when the API answers 409 `job_tech_changed`, then it stays in the list as not sent, later rounds do not send it, and the next saved close is sent
- [x] Given that refused close, when Today shows its reason, then it says "This job is with another tech now."
- [x] Given that refused close, when the job screen asks, then no close waits for the job
- [x] Given a saved close that had landed without its answer, when it is sent again and the API answers 409 `idempotency_key_reused`, then it leaves the list, counts as closed in the round and the job leaves the saved copy
- [x] Given a saved move, when the API answers `idempotency_key_reused`, then it is not counted as sent

## Entry by entry (B573)

- [x] Given three saved closes, the middle one broken, when the phone reads the list, then the other two are kept in order and sent with their keys (today's list and the B28 list)
- [x] Given a broken move or photo and a good close, when the phone reads the list, then the close is kept and sent
- [x] Given entries that are null, a text, a number, of an unknown kind, or whose body names another business, when the phone reads the list, then each is kept aside and the good ones stay
- [x] Given a broken entry, when another action is saved, sent and removed, then the broken one is still on the phone exactly as it was read, also after the last good one left and after a restart
- [x] Given a saved text cut short or that is no list, when the phone reads it and a new close is saved, then the new close is kept and the old text is still on the phone as one broken entry
- [x] Given an entry kept aside that a later read can read, when the app starts again, then it is back in the list with its key
- [x] Given a B28 list with a broken entry, when it moves into the one list, then the broken one moves too; when the app was killed before the old list went, then it is there only once
- [x] Given the move of the B28 list can't be written, when the phone reads it, then the old list stays
- [x] Given a broken entry, when rounds run, then it is never sent and holds no other action of its job
- [x] Given a broken close of a job, when the job screen asks, then Close shows
- [x] Given 51 broken entries, when the list is written, then the newest 50 are kept, and every good entry
- [x] Given a list that can't be read (locked keychain), when the phone reads it, then nothing counts as broken and a later read works
- [x] Given a broken entry with a customer email, when it is read, kept, dismissed and dropped, then nothing is logged

## What the person sees (B573)

- [x] Given 1 or 3 broken entries, when Today shows, then one row says "1 saved change on this phone can't be read, so it was not sent. Check your open jobs." or "3 saved changes on this phone can't be read, so they were not sent. Check your open jobs."
- [x] Given that row, when the person taps Dismiss, then the broken entries leave the phone, waiting and refused ones stay, and the screens are told
- [x] Given a Dismiss that can't be written, when it fails, then the broken entries stay listed
- [x] Given a broken entry and 2 waiting, when the offline bar counts, then it says 2

## Sign out and delete

- [x] Given 1 close waiting and 1 broken entry, when the person taps Sign out, then the warning says "2 changes not sent yet" and "1 closed job and 1 change that can't be read are still on this phone. If you sign out now, they are dropped."
- [x] Given only broken entries, when the person taps Sign out, then the warning shows
- [x] Given the warning, when the person taps "Sign out and drop them", then waiting and broken entries leave the phone and refused rows stay
- [x] Given a broken entry beside good ones, when the delete screen reads the list, then the good ones are counted and it is told as broken; when the wipe runs, then nothing of this person stays

## Permissions

- [x] Given Olive's saved list with a broken entry, when Ann uses the phone, then Ann sees no row, no count and no entry of it, and nothing of Olive's is sent
- [x] Given a saved close whose body names another business than its entry, when a round runs, then it is not sent
- [x] Given Olive's close with her id and a job that is Mike's now, when the API gets it, then 409 `job_tech_changed` and nothing is saved (covered by B535, `job-close.routes.db.test.ts`)

## Out of scope

- A saved status move or photo of a job that went to someone else: those routes have no `techId`
- The owner closing a tech's job on the phone (B522): that screen sends the tech it opened with
- Showing which job a broken entry was for, or repairing one
- Reporting broken entries (waits on Sentry, ADR 0005)
