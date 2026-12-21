# Acceptance: Settle-up day (B195)

Source: Edan #286 (2026-12-18), backlog B195, designs approved 2026-12-21 (see `shape.md`).
Clock in tests: Monday, Dec 21, 2026, 10:00 in America/New_York, unless a line says otherwise.
Weekdays: 0 Sunday to 6 Saturday.

## API: the day and its date

- [ ] Given a new business, when the owner reads its details, then `settleUp` is `{ weekday: 5, nextOn: "2026-12-25" }`
- [ ] Given a business that existed before this change, when the owner reads its details, then its weekday is 5 (Friday)
- [ ] Given the day is Monday (1), when the owner reads its details on Monday Dec 21, then `nextOn` is "2026-12-21" (today counts)
- [ ] Given the day is Friday and the clock is Friday Dec 25, 23:30 in New York (Dec 26 in UTC), when the owner reads its details, then `nextOn` is "2026-12-25" (the business zone decides, not UTC)
- [ ] Given the day is Sunday (0) and the clock is Saturday Dec 26, 23:59 in New York, when the owner reads its details, then `nextOn` is "2026-12-27"
- [ ] Given the owner sends `{ settleUpWeekday: 1 }`, when it saves, then the answer is 200 with the whole business, `settleUp` `{ weekday: 1, nextOn: "2026-12-21" }`, and the other fields unchanged
- [ ] Given the owner sends only `settleUpWeekday`, when it saves, then it counts as a field (no "Send at least one field" error)
- [ ] Given `settleUpWeekday` is 7, -1, 2.5 or "fri", when the owner sends it, then the answer is 400 `validation_failed` and nothing is saved
- [ ] Given the day changes from 5 to 1, when it saves, then past settlements, balances and ledger lines are unchanged and no settlement is created (closing stays manual)
- [ ] Given the day changes from 5 to 1, when it saves, then the audit log has one row with old 5 and new 1; sending 1 again writes no audit row
- [ ] Given business A's day is Monday, when anyone in business A reads History months, then the answer has `settleUp` `{ weekday: 1, nextOn: "2026-12-21" }`, for the owner and for a tech alike

## Permissions

- [ ] Given a tech or dispatcher of business A, when they send `settleUpWeekday`, then they get 403 `permission_denied` and the day is unchanged
- [ ] Given the owner of business B, when they read or change business A's settle-up day, then they get 404 `not_found`
- [ ] Given a tech of business B, when they read business A's History months, then they get 404 and no settle-up day of A
- [ ] Given the database (RLS), when a member of business B selects or updates business A's row, then they see and change nothing

## Phone: Business settings (Me tab)

- [ ] Given the owner, when the Me tab shows, then the business settings card has a "Settle-up day" row reading "Friday" (the saved day)
- [ ] Given a tech or dispatcher (no `business.manage`), when the Me tab shows, then there is no "Settle-up day" row
- [ ] Given the owner taps the row, when the sheet opens, then it reads "Settle-up day", "The day each week you square up with your techs. Past settle-ups stay as they are. You still close each one yourself.", lists Monday to Sunday with "Default" under Friday and a check on the saved day
- [ ] Given the sheet with Friday saved, when it shows, then the summary reads "This week closes" "Fri, Dec 25" and "Then every" "Friday"
- [ ] Given the owner taps Monday, when the sheet updates, then the check moves to Monday and the summary reads "Mon, Dec 21" and "Monday", before anything is saved
- [ ] Given the owner picked Monday, when they press Save, then one PATCH is sent with only `{ settleUpWeekday: 1 }`, the sheet closes and the row reads "Monday"
- [ ] Given the saved day is picked again, when they press Save, then nothing is sent and the sheet closes
- [ ] Given the save fails (offline, 5xx), when the answer lands, then the sheet stays open with the picked day and an error line, and the row keeps the old day
- [ ] Given the save answers 403 or 404, when it lands, then the sheet closes and the row is hidden (no longer allowed)

## Phone: History

- [ ] Given the owner and the day is Friday, when History opens, then an info card reads "This week's settle-up closes Fri, Dec 25. Change the day in Business settings."
- [ ] Given a tech, when History opens, then the info card reads only "This week's settle-up closes Fri, Dec 25."
- [ ] Given the owner saved Monday in Business settings, when History shows next, then it reads "closes Mon, Dec 21" (it asks again, no stale day)
- [ ] Given History is loading or failed, when it shows, then there is no settle-up card

## Web: Business details

- [ ] Given the owner opens Business details, when the drawer shows, then a "Settle-up day" card reads "The day each week you square up with your techs", a "Day" field shows the saved day, and the line "This week closes Fri, Dec 25. You still close each settle-up yourself."
- [ ] Given the owner opens the Day field, when the list shows, then it has Monday to Sunday with "Default" on Friday
- [ ] Given the owner picks Monday, when the list closes, then the field reads "Monday" and the line reads "This week closes Mon, Dec 21. You still close each settle-up yourself." before Save
- [ ] Given the owner changed only the day, when they press Save, then one PATCH is sent with only `{ settleUpWeekday: 1 }`
- [ ] Given the owner changed the name but not the day, when they press Save, then `settleUpWeekday` is not sent
- [ ] Given the owner picks a day and presses Cancel, when the drawer opens again, then it shows the saved day

## Out of scope

- The tech's "My settle-ups" screen with its "Right now" card and "settle on Fri, Dec 12"
  (`design/mobile/earnings` `73:4251`): that screen is not built yet (B194 left it out). It
  needs its own row; it can read the date from `listHistoryMonths.settleUp`
- Closing a week on the settle-up day by itself, reminders or notifications on that day
- Changing past settle-ups, or a settle-up period label ("Dec 19 - Dec 25") from the weekday
- A "closes" line on web History or Money (no web design)
- The business logo (B148) and the close photo (B314) rows of the same designs
- A full phone Business settings screen (no design); the row lives on the Me tab for now
