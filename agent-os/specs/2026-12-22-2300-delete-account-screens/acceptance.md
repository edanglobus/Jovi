# Acceptance: Delete my account screens (B324)

Each line becomes one test with the same words. Sources: backlog B324, the two v0-release designs, Edan
on #623, B391, B243, B396. People as in B323: Avi sole owner of Bright Home, Dani and Mike techs there.
Where: [S] shared steps, [W] web DOM test, [P] phone plain TS test. [S] holds for both apps.

## Find it

- [ ] [P] Given Dani is logged in, when the Me tab shows, then it has an "Account" row that opens the login rows with "Download my data" and "Delete my account" below them
- [ ] [W] Given Avi is on Settings, when he picks My account, then `/settings/account` shows his email, his username, "Download my data" and "Delete my account"
- [ ] [W] Given `/settings`, when it opens, then the Business tab is picked and Business details works as before

## What is erased and what blocks

- [ ] [W] [P] Given Dani has nothing open, when delete opens, then it says that login, name, email and phone go, that it can't be undone, that money lines stay as "Removed person", and that data can be downloaded first
- [ ] [W] [P] Given nothing blocks, when delete opens, then each listed business has its own line "$0.00 open in Bright Home"; while something blocks, no $0.00 line shows
- [ ] [W] [P] Given Avi is the sole owner of Bright Home, when delete opens, then it says that Bright Home closes, its techs lose access, and its jobs, customers and money records are kept, not erased, and no one can open them; it promises no days to undo it
- [ ] [W] [P] Given Avi has a co-owner, when delete opens, then no line says that the business closes
- [ ] [W] [P] Given Dani owes $310 and Mike is owed $85, when Avi opens delete, then "Dani owes $310.00" and "Mike is owed $85.00" come first and there is no DELETE field or delete button
- [ ] [P] Given Dani owes Bright Home $40 and another business owes her $85, when she opens delete, then each shows on its own line with the business name, never added up
- [ ] [W] [P] Given a balance of a removed person, when it is listed, then its name reads "Removed person"
- [ ] [W] [P] Given a job on the way or arrived blocks, when delete opens, then a line names the business and how many jobs, after the balances, and there is no delete button
- [ ] [P] Given a person with no business, when delete opens, then no business line and no $0.00 line shows, and they can go on
- [ ] [S] Given a balance was settled after delete was closed, when it opens again, then it is read again and the old answer never shows
- [ ] [W] [P] Given the read fails or there is no network, when delete opens, then it says so with Try again and there is no delete button

## Download first

- [ ] [W] [P] Given 2,000 jobs or fewer, when "Download my data" is pressed, then `exportJobs` is asked once with no filter and the file downloads (web) or opens in the share sheet (phone)
- [ ] [W] [P] Given `exportJobs` answers `export_too_large`, when the person has `export.run` in two businesses, then one export is queued for each, the screen says to wait for the notice before deleting, and a business without `export.run` is named as not included
- [ ] [W] [P] Given that answer and no `export.run`, then nothing is queued and the screen points to History, month by month
- [ ] [W] [P] Given two exports are queued and one fails, then that business is named, the screen still says to wait for the notice of the other, and Try again or Download again sends only the failed one with the same id
- [ ] [W] [P] Given `exportJobs` answers `permission_denied`, then the screen names the businesses whose jobs can't be downloaded, points to History and has no Try again
- [ ] [W] [P] Given the export fails for another reason, then an error with Try again shows, and delete still works
- [ ] [P] Given Dani's export is on its way, when her session ends, Mike logs in and the answer lands, then no file is written and no share sheet opens
- [ ] [P] Given Dani's file is being written, when Mike logs in or her account is known to be deleted before it is done, then the file is removed and no share sheet opens
- [ ] [W] [P] Given no export was made, when the person deletes, then nothing stops them

## Type DELETE and get the code

- [ ] [S] Given the field is empty or holds another word, when the button is pressed, then no code is asked for
- [ ] [S] Given " delete " is typed, when the button is pressed, then one code is asked for and the code step shows the login email
- [ ] [S] Given the button is pressed twice at once, then `requestAccountDeletionCode` is called once
- [ ] [S] Given the send answers `resend_too_soon`, then the code step opens
- [ ] [S] Given the send answers `rate_limited`, `email_unavailable` or a 5xx, or finds no network, then the step stays, the message for that answer shows and DELETE stays typed
- [ ] [S] Given the send answers `no_login_email`, then "This account has no login email. If you just deleted it, log out." shows with Log out and no Try again
- [ ] [S] Given a code was sent, when fewer than `resendAfterSeconds` have passed, then resend is off with the time left; after it, one press sends one new code and empties the digits

## Delete with the code

- [ ] [S] Given 5 digits, when delete is pressed, then nothing is sent
- [ ] [S] Given 6 digits, when delete is pressed, then `getAccountDeletion` is read again first; a business that now closes or a new block shows step 1 and nothing is sent
- [ ] [S] Given that read fails, then nothing is sent, the digits stay and Try again shows
- [ ] [S] Given 6 digits, when delete is pressed twice at once, then `deleteMyAccount` is called once with that code
- [ ] [S] Given a wrong, expired or used up code (`code_invalid`), then the digits are emptied, "That code didn't work. Ask for a new one." shows and the person stays logged in
- [ ] [S] Given `rate_limited`, then it says to wait a few minutes and the person stays logged in
- [ ] [S] Given `open_balance` or `started_job`, then step 1 shows again with a fresh read of what blocks
- [ ] [S] Given the delete answers `no_login_email`, then the same message and Log out show as for the send
- [ ] [S] Given the delete was sent and got no answer or a 5xx, then "We don't know yet if your account was deleted" shows, the digits stay, Try again is the main button and sends the same code, and resend is off
- [ ] [S] Given a delete with no answer, when Try again gets `rate_limited`, then it says to wait and still says that we don't know yet
- [ ] [W] [P] Given a delete with no answer, when the check before Try again fails, then no line says that nothing was sent
- [ ] [S] Given a delete with no answer, when delete is closed and opened again, then a send answering `no_login_email` shows Log out, and any other answer goes on as the first time
- [ ] [S] Given any call answers 401 or `session_ended`, then the flow stops: no more calls and no log out by the flow
- [ ] [S] Given the first answer was lost and the account is gone, when Try again gets 200, then the person is logged out as after the first
- [ ] [W] [P] Given the delete is on its way, when the person presses Cancel, Escape or back, then it stays open until the answer
- [ ] [W] Given we don't know yet if the delete worked, or its log out failed, when the person goes back in the browser, then the dialog stays; Cancel (not known) or Try again (log out) lets go, and so does a reload
- [ ] [W] [P] Given Cancel before any delete was sent, then nothing was deleted, and opening again starts at step 1 with empty fields

## Log out after

- [ ] [S] Given the delete has not answered 200, then log out is never called
- [ ] [W] Given Avi signed in with the box off or remembered, when the delete answers 200, then log in shows, also after a reload, and his saved reads and New job draft are gone
- [ ] [W] Given the API ended the session already, when log out runs, then "session not found" and `session_invalid` count as logged out
- [ ] [W] Given log out fails after the 200, then only "Your account is deleted" with Try again shows, it can't be closed, and Try again calls log out and not the delete
- [ ] [W] Given Avi's delete is on its way, when his session ends, Bo logs in and then the 200 lands, then Bo stays signed in
- [ ] [P] Given the delete answers 200 and the network drops, then Welcome shows, also after a restart
- [ ] [P] Given Dani's code request or delete is on its way, when her session ends, Mike logs in and the answer lands, then nothing of Mike's is wiped and he stays signed in
- [ ] [P] Given Dani's wipe runs after the 200, when her session ends and Mike logs in before it is done, then the flow does not log Mike out

## Unsent work on the phone

- [ ] [P] Given 2 moves and 1 close wait to be sent, when delete opens, then they are named with "Keep my account" and "Delete and drop them", and no code can be asked for before the second is picked
- [ ] [P] Given 1 close was refused, when delete opens, then it is named as "not accepted", apart from what waits, with the same two buttons
- [ ] [P] Given the saved list can't be read or its source is not set, then it says so with Try again, and no code or delete is sent
- [ ] [P] Given the saved list is broken (read, but not a list), then it says that some changes can't be read and will be dropped, with the same two buttons
- [ ] [P] Given "Delete and drop them", when the delete is refused or finds no network, then the saved actions are all still there
- [ ] [P] Given the delete answers 200, then waiting and refused actions and kept photos of this person are gone before the log out, and another person's stay
- [ ] [P] Given the delete answered 200, when the wipe fails or takes over 5 seconds, then the person is still logged out
- [ ] [P] Given the export file was shared, when the wipe runs, then it is gone from the app's cache
- [ ] [P] Given an export written after the wipe ended and before the log out, then it is not shared and is removed from the cache
- [ ] [P] Given an action is saved after the code was sent, when delete is pressed, then the warning shows again before anything is sent

## The mark on the phone (after a crash, a lost answer or a failed wipe)

- [ ] [P] Given delete is pressed, then a mark "sent" with the user id is saved before the call; if it can't be saved, nothing is sent and Try again shows
- [ ] [P] Given a 409 or 422 to the delete, `no_login_email` too, then the mark goes and nothing is wiped, also on Log out
- [ ] [P] Given a 401, 429 or another 4xx, then the mark is as it was before that send: gone after a first send, kept after one with no answer. What was seen since stays: the session's end is kept, and a mark that a new log in took away does not come back
- [ ] [P] Given a 200, then the mark is "deleted" before the wipe starts, and goes only when the wipe worked
- [ ] [P] Given a mark "deleted", when the app starts, then that person's saved actions, photos and export file are wiped and no one else's
- [ ] [P] Given a mark "sent", when a code request answers 202, then the mark goes; when it answers `no_login_email`, then the mark is "deleted" and Log out wipes first
- [ ] [P] Given a mark "sent", when the session ends, then nothing is wiped yet, the saved closes stay, and no one else sees or sends them
- [ ] [P] Given a mark "sent" and the session ended, when the same person logs in again, then the mark goes and their saved closes are sent; the same token coming back (the phone could not read the session for a moment) is no new log in, and the mark stays
- [ ] [P] Given a mark "sent" and the session ended 7 days ago or more, when the app starts, then they are wiped as for "deleted"; 1 minute under 7 days, they stay
- [ ] [P] Given a mark "sent", when the app starts with that person still signed in, then nothing is wiped
- [ ] [P] Given a mark "sent", when that person's token was made 5 minutes or more after the end of the token of the send (server times: also with the phone's clock 20 minutes behind or 3 days ahead, and also seen at app start), then the mark goes and nothing is wiped; an older token, or one of the two that can't be read, changes nothing
- [ ] [P] Given a mark "sent" with no end of session on it (the app was killed), when the app starts and that person is not signed in, then the 7 days start now
- [ ] [P] Given the end of the session on the mark is still to come (the phone's clock was set back), when the app starts, then the 7 days start now

## Permissions

- [ ] [S] Given any step, when it calls the API, then no user id, email or business id is sent with the read, the code or the delete
- [ ] [W] [P] Given Dani is a tech, when delete opens, then only her own balance shows
- [ ] [W] Given Dani logs in on the web, then she still sees "Use the Servlex phone app"
- [ ] [W] [P] Given any step or failure, then no log line, URL or saved value holds the code or the email

## Look

- [ ] [W] [P] Given every word on these screens, then it comes from `t()` and names no trade
- [x] Real browser at 390 px (Chromium, looked at 2026-12-22; no test): My account and every step of the dialog do not scroll sideways, a long email wraps, and the dialog's buttons can be reached

## Out of scope

- The undo of a closed business (B387); delete on the web for techs and for a person with no business (B432); a second device
- Files other exports left in the phone's cache, and the 24 h New job draft: as after any sign out today
- Help (B328), change password on the web, a Name row (needs an API change), telling the techs of a closed business
- Remembered sessions in other tabs: they end at their next refresh (B442)
