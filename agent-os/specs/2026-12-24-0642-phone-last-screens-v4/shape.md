# Shape: Me, Account, Notifications and My schedule in v4 (B354)

The look only: what each screen reads, sends, opens and may do stays. **No API, contract, table or permission change.** Pictures:
`design/v4/onboarding/phone-me.png`, `design/v4/empty-states/phone-notifications.png`, `design/v4/v0-release/phone-delete-account.png`.
Screens with no picture are built from the v4 components the way Today (B352), Business settings (B476) and Customers (B507) are.

## Every phone screen still on the old kit (2026-12-24)

Old kit: `LegacyButton`, `StateCard`, `Notice`, `TextField`, and the v3 names `colors`, `textStyles`. 39 files import `LegacyButton`.

| Screens                                                                                                                                                                                                                                                                                              | Where                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Me (its rows, Sign out), Account, its four edit pages, Delete account; Notifications, its settings, "Don't miss a job"; My schedule; the shell's offline bar, left out notice and "Coming soon"                                                                                                      | **Here**                     |
| Offer page; hand back, canceled job, location views, photo sheets, not sent bar, "gone" page, state cards                                                                                                                                                                                            | Part 2: PR 899 has the code  |
| Owner job, its edit page and three sheets; Help                                                                                                                                                                                                                                                      | Part 3: PR 902 has the code  |
| Tech's balance and its lines, question line, three Settle-up pages, History, a month, its two sheets, past job                                                                                                                                                                                       | Part 4: money, own review    |
| Jobs' filter sheet and saved sets; Today's state cards, job actions and cancel sheets; Pick techs, business picker and small parts of New job; Job types, its share and Settle-up day sheets; Join and Invitation; state cards of Calendar and Customers; phone number log in, legal links, `Dialog` | Part 5: sheets and leftovers |

**The offer page is in the row's name but not here.** It lives in `features/tech-job`, which PR 899 changes now. B355 (delete the
old kit) must wait for parts 2 to 5.

## Old components that can be deleted

**None after this item.** Each still has users in parts 2 to 5:

| Component      | Files now | Left after this item | Last ones                                            |
| -------------- | --------- | -------------------- | ---------------------------------------------------- |
| `LegacyButton` | 39        | 33                   | all parts; also inside `StateCard` and `Dialog`      |
| `StateCard`    | 22        | 20                   | all parts                                            |
| `TextField`    | 7         | 4                    | hand back, cancel sheet, question line, phone log in |
| `Notice`       | 5         | 3                    | tech job page, History, Job types                    |

`IconButton` and `Dialog` are used by v4 screens and stay. No component of `@jovi/ui` is unused today; only the constant
`typography` is. It stays until B355: `packages/shared/src/tokens.test.ts` guards it, and that test is not in the list below. Metro ships every export of a door, used or not, so a component costs its bytes until it is deleted.

## Size

Base `17cf43c5`, exported with CI's flags: iOS 5,521,272, Android 5,525,054 (cap 5,600,000, about 75 KB left). This item must end **under its
base** on both. The gain comes from the style sheets, frames and rows deleted below, not from the old kit. Measure after the first screen, not at the end.

## Shared parts (each has two users or more)

| Part                                                          | Where                          | Replaces                                                              |
| ------------------------------------------------------------- | ------------------------------ | --------------------------------------------------------------------- |
| `PageSection` (`title`, `children`): gray words over a card   | `@jovi/ui`                     | `BusinessScreen`'s own; Me and Account use it                         |
| `CardPart` (`title?`, `isFirst`, `isLast`, `children`)        | `@jovi/ui`, beside `GroupCard` | the inside of `CustomerPart`; the inbox uses it, one row a list item  |
| `EditPage`: gets `back` and the words of Save from its caller | `features/shell`               | `business-settings/EditPage` and `me/EditScreen`                      |
| `ReadNote` (`text`, `line?`, `isError?`, `retry?`)            | `features/shell`               | `StateBox`, `ScheduleStateCard`, `OfflineNote`, Account's `StateCard` |

Deleted too: `Header`, `SwitchRow`, `NotificationRow`, `NotificationsLinks`, `AgendaRow`, `DeleteCode` (`EmailedCode` for both screens), unused words in `en.ts`.

## Me

One scroll: businesses (as today), **Your account** (Account, Notifications, Notification settings), Help, Customers (stays last), Sign out.
All `GroupCard` and `ListRow`. `me-links.ts` holds the rows; the paths and labels don't change.

- The picture's name and email on the Account row need a new read on Me, and "Download my data" on Me moves a row that B324 put on
  Account. Both change behavior, so they are left out (see Not here). So there is no "Your data" title over Help alone
- Sign out: `Button` `secondary`. It is not in the picture and drops nothing by itself; red stays for deleting. The warning dialog stays

## Account and its pages

- Account: `DetailPage` ("‹ Me", as behind the sheet in the picture). The line about one login, a card with Username, Email and Password
  and their `value`, the footer line as the card's `note`, then "Your data"
- "Your data": Download and Delete as `ListRow`s with their hint. Delete is no longer red here: the row only opens the sheet, where red is
- Change password, username, email and the code: `EditPage` with "‹ Account", `Input` and `PasswordInput` (Show and Hide as in log in), the
  message over the button, `FormNote` for "Saving logs you out on your other devices"
- `Input` turns red only with words. Every marked field has its line today (`mark` always sets one), so nothing is lost
- Delete account keeps its look, which is the approved picture. Only its v3 color and text names become `tokens`

## Notifications

- Frame: `TabPage` with "‹ Me". Back goes back, or to Me when there is nothing behind
- **A row**: title; line "Bright Home, 9:41 AM"; not read yet: a `Badge` "New" at its end (a dot and bold words said nothing to a screen reader).
  Read: a chevron, and only when a press opens something. A read row that opens nothing is no button: its press does nothing today
- **Empty**, from the picture: "Nothing new", a card "You hear from us when", and "Choose what you hear about", which opens the settings.
  The rows follow what the API really sends, by permission, not by role. The picture's "A week is closed" is out: the category
  exists, but nothing sends it yet. Add the row with the code that sends it

| Who            | Row                     | Line                                                        |
| -------------- | ----------------------- | ----------------------------------------------------------- |
| `job.view_all` | A tech takes a job      | Or nobody does in time, so you can send it on               |
|                | A job is closed         | With the amount, only with `balance.view_all`; else no line |
|                | A tech gives a job back | So you can send it to someone else                          |
| `job.accept`   | You get a job offer     | Accept it or pass                                           |
|                | A job changes           | Or is canceled                                              |

An owner holds every permission, so gets all five, the `job.view_all` rows first. With neither: "Nothing new" and no card or link

- **Settings**: the same switches in a `GroupCard`, "Always on" as the line, the business chips as today
- **Off or not asked yet**: a card row with a bell, the words and a small button that does what it does today
- **"Don't miss a job"**: `SheetPage` with the two points as rows and both buttons in the footer. Still a `modal` route

## My schedule

- `TabPage` "‹ Today", the line under the title, chips, then a `GroupCard` per day with its number of jobs
- A row: title the job type; line "2:00 PM, Bright Home, 12 Oak St", and the reminder on a line of its own; `Badge` with the status word at the end.
  Its words open the job. Nothing is cut
- No jobs: `EmptyRow` with a calendar, under the chips when there are any. Loading, failed, offline: `ReadNote`; offline over a last read keeps the days

## Shell

- Offline bar and left out notice: a card row with an icon (`wifi-off`, `info`), same words, still an alert
- "Coming soon" (someone with no part on Today): an `EmptyRow` in a card

## Existing tests that change

| Test                                      | What                                                                                                |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `me/login-security-edits.test.ts`         | "each show a chevron": read from the drawn page (button, label and value), not from the file's text |
| `business-settings/business-page.test.ts` | Me's order: `NotificationsLinks` is now inside `MeLinks`                                            |
| `customers/customers-list.test.ts`        | Only its mock of `NotificationsLinks`                                                               |

All others stay as they are (`inbox.ts` still gives title, business and time apart; the screen joins them), also the ones that read these screens as text.

## Autopilot defaults

- Split into five parts: one PR for about 50 files would hide a mistake in a money screen, and two parts are in open PRs
- The rows that the picture and the API say differently follow the API
- `EmailedCode` stays apart from log in's `CodeStep`: it says where the code went, can change the email, and its error is the page's
- Decided while building: "Turn on notifications" is a row that opens the explainer (its button would say the same words twice); the
  settings page is titled "Notification settings", as its row on Me; the rows of "You hear from us when" are `CheckRow`s with an icon in
  a round mark, as in the picture; `backOr(href)` in the shell is the one "back, or there" of these pages; ReadNote's `line` keeps My schedule's second sentence
- `ReadNote` instead of `EmptyState` with Bax for no internet: Bax there is approved for Jobs only

## Not here

Name and email on Me's Account row, Download my data on Me (needs a small row of its own); parts 2 to 5; dark mode; new words for
notification kinds; `features/owner-job`, `help`, `estimates`, `tech-job`, `photos`.
