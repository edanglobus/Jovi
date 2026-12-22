# Acceptance: Delete my account screens (B324)

Each line becomes one test with the same words. Sources: backlog B324, the two v0-release designs, Edan
on #623, B391, B243, B396. People as in B323: Avi sole owner of Bright Home, Dani and Mike techs there.
Where: [S] shared steps, [W] web DOM test, [P] phone plain TS test. [S] holds for both apps.

## Find it

- [ ] [P] Given Dani is logged in, when the Me tab shows, then it has an "Account" row that opens the login rows with "Download my data" and "Delete my account" below them
- [ ] [W] Given Avi is on Settings, when he picks My account, then `/settings/account` shows his email, his username, "Download my data" and "Delete my account"
- [ ] [W] Given `/settings`, when it opens, then the Business tab is picked and Business details works as before

## What is erased and what blocks

- [ ] [W] [P] Given Dani has nothing open, when delete opens, then it says that login, name, email and phone go, that it can't be undone, that money lines stay as "Removed person", "$0.00 open", and that data can be downloaded first
- [ ] [W] [P] Given Avi is the sole owner of Bright Home, when delete opens, then it says that Bright Home closes and its techs lose access, and promises no days to undo it
- [ ] [W] [P] Given Avi has a co-owner, when delete opens, then no line says that the business closes
- [ ] [W] [P] Given Dani owes $310 and Mike is owed $85, when Avi opens delete, then "Dani owes $310.00" and "Mike is owed $85.00" come first and there is no DELETE field or delete button
- [ ] [P] Given Dani owes Bright Home $40 and another business owes her $85, when she opens delete, then each shows on its own line with the business name, never added up
- [ ] [W] [P] Given a balance of a removed person, when it is listed, then its name reads "Removed person"
- [ ] [W] [P] Given a job on the way or arrived blocks, when delete opens, then a line names the business and how many jobs, after the balances, and there is no delete button
- [ ] [W] [P] Given a person with no business, when delete opens, then no business line shows and they can go on
- [ ] [S] Given a balance was settled after delete was closed, when it opens again, then it is read again and the old answer never shows
- [ ] [W] [P] Given the read fails or there is no network, when delete opens, then it says so with Try again and there is no delete button

## Download first

- [ ] [W] [P] Given 2,000 jobs or fewer, when "Download my data" is pressed, then `exportJobs` is asked once with no filter and the file downloads (web) or opens in the share sheet (phone)
- [ ] [W] [P] Given `exportJobs` answers `export_too_large`, when the person has `export.run` in two businesses, then one export is queued for each and the screen says to wait for the notice before deleting
- [ ] [W] [P] Given that answer and no `export.run`, then nothing is queued and the screen points to History, month by month
- [ ] [W] [P] Given the export fails, then an error with Try again shows, and delete still works
- [ ] [W] [P] Given no export was made, when the person deletes, then nothing stops them

## Type DELETE and get the code

- [ ] [S] Given the field is empty or holds another word, when the button is pressed, then no code is asked for
- [ ] [S] Given " delete " is typed, when the button is pressed, then one code is asked for and the code step shows the login email
- [ ] [S] Given the button is pressed twice at once, then `requestAccountDeletionCode` is called once
- [ ] [S] Given the send answers `resend_too_soon`, then the code step opens
- [ ] [S] Given the send answers `rate_limited`, `email_unavailable`, `no_login_email` or finds no network, then the step stays, the message for that answer shows and DELETE stays typed
- [ ] [S] Given a code was sent, when fewer than `resendAfterSeconds` have passed, then resend is off with the time left; after it, one press sends one new code and empties the digits

## Delete with the code

- [ ] [S] Given 5 digits, when delete is pressed, then nothing is sent
- [ ] [S] Given 6 digits, when delete is pressed twice at once, then `deleteMyAccount` is called once with that code
- [ ] [S] Given a wrong, expired or used up code (`code_invalid`), then the digits are emptied, "That code didn't work. Ask for a new one." shows and the person stays logged in
- [ ] [S] Given `rate_limited`, then it says to wait a few minutes and the person stays logged in
- [ ] [S] Given `open_balance` or `started_job`, then step 1 shows again with a fresh read of what blocks
- [ ] [S] Given no network or a 5xx, then the digits stay, and Try again sends the same code
- [ ] [S] Given the first answer was lost and the account is gone, when Try again gets 200, then the person is logged out as after the first
- [ ] [W] [P] Given the delete is on its way, when the person presses Cancel, Escape or back, then it stays open until the answer
- [ ] [W] [P] Given Cancel at any other step, then nothing was deleted, and opening again starts at step 1 with empty fields

## Log out after

- [ ] [S] Given the delete has not answered 200, then log out is never called
- [ ] [W] Given Avi signed in with the box off or remembered, when the delete answers 200, then log in shows, also after a reload, and his saved reads and New job draft are gone
- [ ] [W] Given the API ended the session already, when log out runs, then "session not found" and `session_invalid` count as logged out
- [ ] [W] Given log out fails after the 200, then only "Your account is deleted" with Try again shows, it can't be closed, and Try again calls log out and not the delete
- [ ] [W] Given Avi's delete is on its way, when his session ends, Bo logs in and then the 200 lands, then Bo stays signed in
- [ ] [P] Given the delete answers 200 and the network drops, then Welcome shows, also after a restart

## Unsent work on the phone

- [ ] [P] Given 2 moves and 1 close wait to be sent, when delete opens, then they are named with "Keep my account" and "Delete and drop them", and no code can be asked for before the second is picked
- [ ] [P] Given "Delete and drop them", when the delete is refused or finds no network, then the saved actions are all still there
- [ ] [P] Given the delete answers 200, then waiting and refused actions and kept photos of this person are gone before the log out, and another person's stay
- [ ] [P] Given the wipe fails, when the delete answered 200, then the person is still logged out
- [ ] [P] Given an action is saved after the code was sent, when delete is pressed, then the warning shows again before anything is sent

## Permissions

- [ ] [S] Given any step, when it calls the API, then no user id, email or business id is sent with the read, the code or the delete
- [ ] [W] [P] Given Dani is a tech, when delete opens, then only her own balance shows
- [ ] [W] Given Dani logs in on the web, then she still sees "Use the Jovi phone app"
- [ ] [W] [P] Given any step or failure, then no log line, URL or saved value holds the code or the email

## Look

- [ ] [W] [P] Given every word on these screens, then it comes from `t()` and names no trade
- [ ] [W] Given the dialog and My account at 390 px, then the page does not scroll sideways and the dialog's buttons can be reached

## Out of scope

- The undo of a closed business (B387); delete on the web for techs (B432); a second device
- Help (B328), change password on the web, a Name row (needs an API change), telling the techs of a closed business
- Remembered sessions in other tabs: they end at their next refresh (B442)
