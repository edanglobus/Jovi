# Shape: Tech job page shows what to know (B369)

The phone tech job page shows the address, customer, job type and one next step. It hides the notes,
custom fields, quoted price and time that `getJobWork` already sends. Parent:
`../2026-12-22-0900-ux-review` (small fixes). The API part is done (B367): no route, contract,
database or permission change.

## The change

One new card, "Know before you go", on the page of a job the tech holds. Rows in this order, and
what is missing shows no row:

| Row                                      | From                   | Shows                                                     |
| ---------------------------------------- | ---------------------- | --------------------------------------------------------- |
| Time                                     | `job.scheduledAt`      | "Today 10:30 AM", another day "Dec 24, 2026, 10:30 AM"    |
| Note from the office                     | `job.notes`            | As written, in full, with its line breaks                 |
| The field's own label, one row per field | `customFieldList`      | Text as saved, Yes or No, a number as plain digits (2008) |
| Price told on the phone                  | `job.quotedPriceCents` | "$185.00"                                                 |

No row at all: no card. Look: today's `GroupCard` with one `ListRow` per row, the label as `title`
and the value as `line`, so a long value wraps and VoiceOver reads the label first.

The page has more than one screen of content now, so it scrolls as a whole. Order: the waiting move
card, address, customer with the buttons, then the new card. The next step stays where it is seen
first, on small phones and with large text too.

## Fresh fields right after Accept

After Accept the page starts from the accept answer, which has no field labels (`customFieldList: []`,
B367), and the app's 30 second `staleTime` would keep it that way. So the page always reads the job
again when it opens (`staleTime: 0`), with the held answer on screen meanwhile. If that read finds no
network, the held answer stays.

That read can still be on its way when the tech taps the next step, and its older status must not
come back over the new one. So a good move cancels the read, sets the moved job, then reads again.

With no network that read answers the phone's saved copy, which is from before the move. So a saved
copy never replaces what the page holds (`keepHeld`).

## Code

- `tech-job/job-details.ts` (plain TypeScript, tested): `jobDetailRows(work, zone, now)` gives
  `{ key, label, value }[]`, and `jobWorkReadOptions` holds `staleTime: 0` and `gcTime: 0`
- `tech-job/moved-job.ts` (tested with a real `QueryClient`): cancel, set, read again, used by
  `use-job-work.ts`
- `tech-job/when.ts`: the "Today 10:30 AM" or date text, moved out of `canceled.ts`, which uses it too.
  The key `techJob.canceled.today` becomes `techJob.today`
- `tech-job/components/JobDetails.tsx`: draws the rows, knows nothing of the page
- `screens/JobScreen.tsx`: scrolls, and shows `<JobDetails>`
- `i18n/en.ts`: `techJob.know`, `techJob.know.time`, `techJob.know.note`, `techJob.know.price`; Yes and
  No are the existing `newJob.yes` and `newJob.no`

B378 redesigns the page (Figma 334:3130). It moves `<JobDetails>` as it is, drops the time row (the
header has it) and adds icons.

## Decisions

- **Never on an offer**: `OfferView` has no price, notes or fields, and `offerCard` picks its fields one
  by one. A test keeps it so. The card is drawn by `JobScreen` only
- No start time means "now" in the API. It shows no row: "Now" would be wrong an hour after Accept
- A price of 0 was told to the customer, so it shows "$0.00". Only null shows no row
- "Note from the office", not "Note from Avi" as drawn: the answer doesn't say who wrote it, and the
  hand-back page already says "the office"
- The time is in the phone's own zone, as the offer and canceled pages: `getJobWork` has no business zone
- The job's length ("about 1 hr") and the gate note under Where are B378's
- `customFieldText` exists in the web too. The words come from each app's own i18n, so the shared part
  would be one line: not moved down

## Touches

- `apps/mobile/src/features/tech-job`, `apps/mobile/src/i18n`
- Tables: none
