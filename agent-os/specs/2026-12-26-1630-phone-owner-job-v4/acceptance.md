# Acceptance: owner job, its edit page and three sheets, and Help in v4 (B643)

Each line becomes one test with the same words. Screens run on `apps/mobile/test/screen.fake.ts`; `oldKit()` says what is left of the
old kit. All tests of today stay (one color name changes, see `shape.md`): this moves the look only.

## Owner job

- [ ] Given an open job, then the page shows Jobs, the job type as its heading, its number and time, the customer line, and the Status, Price and Tech share rows, all from v4 parts
- [ ] Given a price, then its row has "Quoted on the phone" under Price and the money at the end; given a tax rate, then its row has the rate's words
- [ ] Given a tech or no tech holds the job, when the Tech share row is pressed, then the sheet opens; given the owner holds it, then the row can't be pressed
- [ ] Given a job that was given back, then a card says who, when and why, with the `undo` arrow in the warning color
- [ ] Given a job that waits for a tech, then Assign is the main button; given one that is Arrived, then Close job is; before that Close job is not, and Edit job never is. Each opens the same page as before
- [ ] Given the job is loading, failed or offline, then its words show, only "failed" in red, with the button for the last two, which asks again; given it was canceled, then "This job was canceled" and no button
- [ ] Given Jobs, when pressed, then the page goes back once

## Edit job

- [ ] Given a job, then the page shows Cancel, "Edit job", the number and tech, the job type row, every field and Save changes, all from v4 parts
- [ ] Given the job type row is pressed, then the job type sheet opens; given a problem with the type, then it shows in red under the row
- [ ] Given a save on its way, then the button shows the spinner; given it failed, then its words show in red over the button and what was typed stays
- [ ] Given the tech is busy, then the same question shows with Change time and Save anyway, and each does as before
- [ ] Given Cancel, when pressed, then the page closes and nothing is sent
- [ ] Given the job is loading, failed or offline, then its words show as on Owner job, with Cancel and no Save changes

## Sheets

- [ ] Given the job type sheet, then each type is a radio row with its usual length and only the picked one is checked; a press picks it as before
- [ ] Given the types are loading, failed or offline, then their words show in the sheet, and the button asks again
- [ ] Given the Tech share sheet, then its title, line, both choices, the API's three amounts and Save share show, all from v4 parts; given no price, then no amounts
- [ ] Given Save share fails or there is no connection, then its words show, only the failure in red, and the pick stays
- [ ] Given either sheet, when the shade or the phone's back is pressed, then it closes and nothing is sent
- [ ] Given the close page's job is loading, failed or offline, then its words show with Cancel, from v4 parts, and the button asks again

## Help

- [ ] Given Help, then its header, the contact card, Common questions and About show the same words in the same order, all from v4 parts, with the version at the end of its row
- [ ] Given Send feedback, when pressed, then its form opens in the card, and sending, its errors and its thanks are as before

## The old kit and size

- [ ] Given `features/owner-job` and `features/help`, then no file imports `LegacyButton`, `StateCard`, `Notice`, `TextField`, `colors` or `textStyles`
- [ ] Given these pages, then every color and size comes from `tokens`, and no word in `en.ts` changed
- [ ] Given the app bundle, then it is not bigger than its base on iOS and on Android, measured with CI's flags, and the limit is not raised (measured by hand, `tasks.md` 6)

## Permissions

- [ ] Given someone without `job.assign`, `job.close` or `job.create` in the job's business, then Assign, Close job or Edit job does not show, as before
- [ ] Given a read of a job that is refused, then its customer, price and buttons are gone, as before
- [ ] Given a tech without `job.close` on Help, then only the split and offline questions show, as before

## Checked by eye

- [ ] Each page and sheet beside the job page and `phone-help.png`, at 320 wide and with large text

## Out of scope

- New words, any change of what a press does, `features/picker-field`, the other old-kit users (B642, B644, B645); deleting the old kit (B355); dark colors (B674)
