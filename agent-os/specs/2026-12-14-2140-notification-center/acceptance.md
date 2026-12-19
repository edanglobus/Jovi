# Acceptance: Notification center and settings screens (B74)

Sources: `reference/v0-acceptance.md` F17 ("Turning a category off stops it at once. A job offer
to a tech cannot be turned off"; "Every notification sent also shows in the notification center;
tapping it opens the job"), Security ("A user of business A never gets a row of business B"),
`reference/product-spec.md` F17 (categories per role, in-app notification center, "Ask for
permission only after an explainer screen; if off, banner with a link to phone settings"), the
approved designs in `shape.md`. Logic lines are vitest on plain `.ts` files in
`apps/mobile/src/features/notifications`; the API is B21's and already tested.

## Inbox

- [ ] Given notifications from the API, when the inbox shows them, then they keep the API's order (newest first) across all businesses
- [ ] Given unread and read notifications, when the inbox shows them, then unread rows are marked unread and the count says how many are unread
- [ ] Given a notification of each category, when its row is made, then its title is the category's words
- [ ] Given notifications from today, yesterday and earlier, when their time is shown, then today shows the time, yesterday says "Yesterday" and older shows the date
- [ ] Given a page with a cursor, when the person reaches the end of the list, then the next page is asked with that cursor; no cursor asks no more
- [ ] Given an unread notification, when the person taps it, then it is marked read
- [ ] Given a `job_offer` with a job, when the person taps it, then the offer screen of that job and business opens
- [ ] Given another tech category with a job, when the person taps it, then the job screen of that job and business opens
- [ ] Given an owner category with a job, when the person taps it, then the Today tab opens
- [ ] Given a notification with no job, when the person taps it, then it is marked read and nothing opens
- [ ] Given no notifications, when the inbox loads, then the empty state shows
- [ ] Given the list is loading, failed or offline, when the inbox shows, then the matching state shows, and failed and offline offer Try again

## Settings

- [ ] Given a tech in a business, when settings show, then only tech categories show
- [ ] Given an owner who does not take jobs, when settings show, then only owner categories show
- [ ] Given an owner who also takes jobs, when settings show, then both sets show
- [ ] Given `job_offer`, when settings show, then its switch is on, can't be changed and says "Always on"
- [ ] Given a category that is on, when the person turns it off, then the change is sent for that business and the switch shows off at once
- [ ] Given a change that fails (any error, also `category_locked`), when the answer comes, then the switch goes back and a message says it was not saved
- [ ] Given a person in two businesses, when they pick the second business, then that business's settings load and changes go to it
- [ ] Given settings are loading, failed or offline, when the screen shows, then the matching state shows with Try again for failed and offline

## Phone permission

- [ ] Given the phone said no to notifications, when the inbox or settings show, then the "Notifications are off" banner shows with a link that opens the phone's settings
- [ ] Given the phone was never asked, when the inbox or settings show, then the "Turn on notifications" banner shows and opens the explainer
- [ ] Given notifications are allowed, or the phone can't tell yet, when the inbox or settings show, then no banner shows
- [ ] Given the explainer, when the person taps "Turn on notifications", then the phone is asked (only from here) and the explainer closes
- [ ] Given the explainer, when the person taps "Not now", then the phone is not asked and the explainer closes
- [ ] Given this build (no push library yet), when the permission is read, then it is "can't tell" and nothing asks the phone

## Permissions

- [ ] Given a person in business A and B, when settings show for A, then the request names A only, and the chips list only the person's own businesses
- [ ] Given a tech, when settings show, then no owner category shows (the API still decides who may change what)

## Out of scope

- See `shape.md`
