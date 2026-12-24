# Acceptance: Me, Account, Notifications and My schedule in v4 (B354)

Each line becomes one test with the same words. Screens run on `apps/mobile/test/screen.fake.ts` where a line says what shows or opens.

## Me

- [ ] Given an owner, then Me shows the businesses, "Your account" with Account, Notifications and Notification settings, Help, Customers and Sign out, in that order
- [ ] Given each row of Me, when pressed, then it opens the same page as before
- [ ] Given changes that wait on the phone, when Sign out is pressed, then the warning shows as before and "Stay signed in" keeps the person in

## Account

- [ ] Given Account, then Username, Email and Password are buttons read aloud with their value, a missing username says "Not set", and the password only "Set"
- [ ] Given the login can't be read, then the page says so with Try again, which asks again; given no connection, then it says that
- [ ] Given Account, then Download my data and Delete my account are below, each with its hint, and Delete opens the delete page
- [ ] Given a file on its way, then Download can't be pressed again; given it failed, then its line and Try again show
- [ ] Given each edit page, then "‹ Account" goes back, and its title, fields and button have the same words as before
- [ ] Given an empty or refused field, when Save is pressed, then its line shows under that field and what was typed stays as before
- [ ] Given a save on its way, when Save is pressed again, then only one call is sent
- [ ] Given a password field, then it is hidden, Show shows it, and it hides again once sent
- [ ] Given the code page with no change in memory, then Change email opens; given a wrong code, then its line shows; given the wait is over, then a new code can be asked
- [ ] Given Delete account, then its steps, words and buttons are as before

## Notifications

- [ ] Given a notification not read yet, then its row has "New", its title, and a line with the business and the time; given a read one, then no "New"
- [ ] Given a row, when pressed, then it is marked read and opens the same page as before; given a saved export, then its file
- [ ] Given a read row that opens nothing, then it is no button and has no chevron
- [ ] Given 60 notifications, then each is its own item of the list, in one card, and the end of the list asks for the next page
- [ ] Given an owner with no notifications, then "Nothing new" and "You hear from us when" show with a tech takes a job, a job is closed and a tech gives a job back, and nothing about a week
- [ ] Given a tech with no notifications, then the card says you get a job offer, a job changes and a week is closed; given someone who is both, then all six
- [ ] Given someone with `job.view_all` but not `balance.view_all`, then "A job is closed" says nothing about an amount
- [ ] Given no notifications, when "Choose what you hear about" is pressed, then the settings open
- [ ] Given loading, failed or no connection, then its words show, with Try again for the last two, which asks again
- [ ] Given the settings, then each switch shows its state, a locked one is on, can't change and says "Always on", and a change that fails goes back with its line
- [ ] Given two businesses, then the chips switch between their settings; given one, then no chips
- [ ] Given notifications are off on the phone, then the row's button opens the phone's settings; given never asked, then it opens "Don't miss a job"
- [ ] Given "Don't miss a job", when "Turn on notifications" is pressed, then the phone is asked and the page closes; "Not now" closes it and asks nothing
- [ ] Given a page opened with nothing behind it, when "‹ Me" is pressed, then Me opens

## My schedule

- [ ] Given jobs on two days, then each day is a card with its title and number of jobs, in the same order as before
- [ ] Given a job, then its row shows the job type, the time in the business's zone, the business, the address and the status word
- [ ] Given an accepted job with a time and reminders on, then its row says when the reminder comes; given reminders off, then not
- [ ] Given a row, when pressed, then that job opens in its own business
- [ ] Given two businesses, then the chips filter the days; given one with no jobs is picked, then "No jobs scheduled" shows and the chips stay
- [ ] Given loading, failed or no connection with nothing read, then its words show, with a button for the last two that asks again
- [ ] Given no connection after a read, then the offline words show over the days

## Shell and shared parts

- [ ] Given the phone is offline or changes wait, then the offline bar's words and count show on each tab as before
- [ ] Given the login left some businesses out, then the notice shows on Today as before
- [ ] Given someone with no part on Today, then "Coming soon" shows
- [ ] Given Customers and Business settings, then they look and work as before on `CardPart`, `PageSection` and the shared `EditPage`

## The old kit and size

- [ ] Given `features/me`, `features/notifications`, `features/my-schedule` and `features/shell`, then no file imports `LegacyButton`, `StateCard`, `Notice`, `TextField`, `colors` or `textStyles`
- [ ] Given the new screens, then every word comes from `t()`, every color and size from tokens, and no word key of these features is left unused
- [ ] Given the app bundle, then it is smaller than its base on iOS and on Android, measured with CI's flags, and the cap is not raised

## Permissions

- [ ] Given a tech, then Me has no business row and no Customers row, as before
- [ ] Given a person of business A only, then the settings and My schedule ask only for A, as before
- [ ] Given another person signs in on the same phone, then nothing of the last one shows on Account, Notifications or My schedule

## Checked by eye

- [ ] Me, the empty Notifications and Account beside their pictures; every page at 320 wide and with large text

## Out of scope

- Parts 2 to 5 in `shape.md`, with the offer page (PR 899), Owner job and Help (PR 902)
- Name and email on Me's Account row; Download my data on Me
- Deleting `LegacyButton`, `StateCard`, `TextField` and `Notice` (B355)
