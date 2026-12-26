# Acceptance: offer page, hand back, canceled job, photo sheets and state cards in v4 (B642)

Each line becomes one test with the same words. Screens run on `apps/mobile/test/screen.fake.ts`; `oldKit()` says what is left of the
old kit. All tests of today stay as they are: this moves the look only.

## Offer page

- [ ] Given an open offer, then the page shows Job offer, the job type as its heading, its line and "Accept to see the address and phone number.", with Pass and Accept job, all from v4 parts
- [ ] Given an open offer, when Accept job is pressed, then only it shows the spinner and Pass can't be pressed; the same the other way round
- [ ] Given no network or a refused press, then its words show in red over the buttons and the offer stays
- [ ] Given a taken offer, then "Job taken" and its line show; given one that is gone, then "This offer is no longer open"; Back to Today opens Today from both
- [ ] Given the offer is loading, failed or has no connection, then its words show, only "failed" in red, with Try again for the last two, which asks again

## Hand back

- [ ] Given Give job back, then the question, who sees the reason, three reasons as radio rows with none picked, the note and both buttons show, all from v4 parts
- [ ] Given the three reasons, then they are one radio group named "Reason"
- [ ] Given a reason is pressed, then only that row is picked and read as checked
- [ ] Given no reason, when Give this job back is pressed, then "No reason selected" shows over the buttons, nothing is sent and the button is off until a reason is picked
- [ ] Given "Something else" with no note, when it is sent, then "Add a note to say why" shows under the note and nothing is sent
- [ ] Given it is on its way, then the button shows the spinner, the note can't be changed and Keep the job is off
- [ ] Given it failed, then its words show in red with Try again; given no connection, then not in red, with Check connection; each sends again with the same key
- [ ] Given Keep the job, when pressed, then the page closes and nothing is sent

## Canceled job and job page

- [ ] Given a job the owner canceled, then the page shows "Job canceled", its number and business, type and time, who canceled it, when and why, and the Money, Schedule and Customer rows, all from v4 parts
- [ ] Given that page, when Back to Today is pressed, then Today opens
- [ ] Given a job that is no longer the tech's, then only "This job is no longer yours or it was closed." and Back to Today show, from v4 parts
- [ ] Given a move that waits on the phone, then "Status update pending" and its line show in a row that is read as an alert
- [ ] Given the job page loading, failed or with no connection, then its words show as on the offer page

## Location

- [ ] Given On my way for the first time, then the explainer shows its title, words, both points, Continue and Not now from v4 parts, and each button gives the same answer as before
- [ ] Given location is off, then the page shows what is not shared, and the settings row and Open Settings both open the phone's settings; Continue without goes on
- [ ] Given Continue on its way, then Not now can't be pressed

## Photo sheets

- [ ] Given no photo, then the sheet has Take a photo, Choose from photos and Cancel; given one, then Remove photo too, in red, all from v4 parts
- [ ] Given a row is pressed on an iPhone, then the sheet closes first and the row's action runs once it has gone; on Android it runs at once
- [ ] Given Cancel or a press beside the sheet, then it closes and nothing runs
- [ ] Given an added photo, when its row is pressed, then it shows full size, and a press on it or Close leaves

## Today's notices

- [ ] Given saved changes the API refused, then each has a row with its reason and Dismiss in one card read as an alert, and Dismiss takes only that one away
- [ ] Given changes this phone can't read, then one row says how many, and Dismiss drops them
- [ ] Given offers or the schedule can't be read, then their words and button show with no `StateCard`, and the button asks again
- [ ] Given a job was given back, then the same line shows over the tab bar as before

## The old kit and size

- [ ] Given `features/tech-job`, then no file imports `LegacyButton`, `StateCard`, `Notice`, `TextField`, `colors` or `textStyles`, and `ReasonRow` is gone
- [ ] Given these pages, then every color and size comes from `tokens`, and no word in `en.ts` changed
- [ ] Given the app bundle, then it is not bigger than its base on iOS and on Android, measured with CI's flags, and the limit is not raised (measured by hand, `tasks.md` 7)

## Permissions

- [ ] Given an open offer, then no address, phone, customer name or price is on the page before Accept, as before
- [ ] Given a 404 for a job the page still holds, then nothing of its customer or address shows on the new page, as before

## Checked by eye

- [ ] Each page beside Today and the job page, at 320 wide and with large text

## Out of scope

- A back button on the offer page, new words, any change of what a press does
- `features/board`, `past-job`, `owner-job`, `help` and the other old-kit users (B643 to B645); deleting the old kit (B355); dark colors (B674)
