# Shape: phone Today to v4, owner and tech (B352)

Changes 1 and 5 of `../2026-12-22-0900-ux-review/` (approved by Edan 2026-12-22) and the empty Today of
`../2026-12-23-2100-empty-states/` (approved 2026-12-23). Pictures: `design/v4/ux-review/phone-owner-today.png` (331:2971),
`phone-tech-today.png` (334:3428), `design/v4/empty-states/phone-today.png`, `phone-tech-today.png`. The web did its
half in B346 (`../2026-12-22-2001-web-today-v4/`).

**No API, contract, table or permission change.** Reads: `getBoard`, `listMyOffers`, `getMySchedule`, `getJobWork`,
`getAvailability`. The API picks and orders every row; the app words it.

## The page, top to bottom

One scroll. Each part shows only to who has it. The List / Calendar switch leaves Today: the calendar opens from Jobs (B506, PR 878).
`today.tsx` imports nothing from `features/calendar`. PR 878 cleans that folder; its empty stand-ins for Today's old switch go here.

| Part                                                | Who                                                                |
| --------------------------------------------------- | ------------------------------------------------------------------ |
| Title, line under it, notices                       | everyone (left out businesses, offline bar, not sent)              |
| 1. Offers, a card each                              | `job.accept`                                                       |
| 2. Get started                                      | as today (B330), per board                                         |
| 3. Next job                                         | `job.update_status`; someone with a board: only when there is one  |
| 4. Needs you, Your techs, Later today, Closed today | `job.view_all`, one block per business                             |
| 5. Later today, own jobs                            | `job.update_status`; only jobs of a business without a board above |
| 6. While you wait                                   | `job.accept`, see "Taking jobs"                                    |
| 7. My schedule                                      | `job.update_status`, a row that opens it as today                  |

Line under the title: one board "4 jobs, $895 booked", none today "Tue, Dec 22, an open day". A tech "Tue, Dec 22, 3 jobs"
or "Tue, Dec 22, no open jobs" (also true once the last one closed). Two boards, or not read yet: only the date.

## Owner

| Reason       | Title, then line                                                         | Button                                                        |
| ------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `late`       | "James Carter, Rekey", "Mike is 41 min late" (red)                       | Call Mike (`tel:`); no phone, no button                       |
| `no_tech`    | "Kevin Brooks, Car key", "3:00 PM, not sent to anyone yet" (orange)      | Assign, "Who should take it?" (`whoTakesItRoute`; null: none) |
| `not_closed` | "2 jobs not closed", "From yesterday, Mike"                              | Review, the Jobs tab (Needs you is on top there)              |
| `question`   | "Dani has a question", "Sarah Miller, Lockout"                           | Review, that past job                                         |
| `balance`    | "Dani owes $310.00" / "You owe Dani $310.00", "6 jobs since Fri, Dec 18" | Settle up, that tech's balance screen (`settlement.manage`)   |

- Once a no tech job was offered, its line says "3:00 PM, no tech yet, offered to 2 techs". "urgent" is added. No set time: how long it waits. Another day: its day too
- Jobs shows one business, the first (B41). For any other board, Review of `not_closed` opens Job actions with those jobs
- More than the 50 rows listed: a last line says how many more
- **Your techs**: "On the way to Sarah Miller, 10:30 AM", "At ...", "Due at ...", "Free until 1:30 PM", "Free now", "Not taking jobs".
  On a job and off: the line adds "not taking new jobs" (today's B149 mark). A tap opens the job they are on, else
  their next one in Later today; none: no chevron
- **Later today**: "Linda Park, Smart lock install", "1:30 PM, Carlos"
- **Closed today** (kept, not drawn): only when there are any; the day's money at the end of the band
- **Job actions** (B220) stays: a tap on a late row, a tech on a job or a Later today row opens it. It gets "Open the job"
  over Cancel job; with neither, no tap. The phone's job page can't cancel, so the sheet can't go yet. A no tech row
  opens the job page, a closed done one its past job, both as in Jobs
- **Other open jobs** (`open-jobs.ts`): a not closed row opens Job actions of the oldest one. Under Cancel job the sheet lists the open jobs
  with no row of their own: the tech's others and, for the not closed row, the others from before today. A press turns the sheet to that job
- **Empty**: "You're all caught up" with a check; no jobs today "Nothing booked today, Press + when a customer calls."
  and two outline rows; jobs today but none later: one calm line. No `job.create`: without the "Press +" line

## Tech

**Offer card**: "New offer", "Sent 2 min ago", the job type, "5:15 PM, Round Rock, about 8 mi" ("Now" with no time, "Urgent"
first), Pass and Accept job. A tap on the words opens the offer page, as today.

- Both buttons use `offerFlow` (its fresh token retry, B395 and B513), but stay on Today: no page opens. Accepted: success
  haptic, the card goes, the schedule is read again. Taken or gone: the card goes and a line over the offers says so
- Accept is never kept for later (F15). A failure keeps the card, with its words on it. One answer at a time per card
- No address, phone, customer or price before Accept (F2)
- Distance: one reading per offer while Today is open, never one per refresh (the API allows 10 an hour); never asks for location

**Next job card**: "Next job", "In 49 min", the customer, "Lockout, 10:30 AM, 12 Oak St", one main button, Call.

- Which: a job on the way or arrived first (also from an earlier day), else the earliest accepted one from today on. A job whose
  close waits on the phone is skipped
- The label is the status word once on the way ("On the way", "Arrived"). The main button is the job page's `nextStep`: On my way, I've arrived,
  Close the job (opens the close screen; needs `job.close`)
- On my way uses `useJobWork` as the job page does: location explainer first (in a full screen `Modal`), one move, saved with no
  network. Once it is taken or saved, directions open. Only On my way does that
- A job of a later day shows "Tomorrow" or its date, with no main button. Its time passed: "Due now"
- **Later today**: "1:30 PM, Linda Park", "Smart lock install"; opens the job. The schedule has no name, so each of today's jobs is read
  with `getJobWork` (it also saves them for offline): when Today comes to the front and with the schedule after a change. Until then, or with no name: the job type, then the address
- **Empty**: "Your next job shows here" and two outline rows
- Jobs still open from before today: the My schedule row says "2 jobs still open from before today"

**Taking jobs** ("While you wait"): a switch on `getAvailability` and `setAvailability`, one row per business (named when there
are two or more). It shows with no offer and no next job, and always for a business that is off, so nobody gets stuck off. The switch waits
for the answer; a failure puts it back and says so. Not read or refused: no row.

## States

- Board: loading, offline, failed as today (a failed reload keeps the board; 403 or 404 drops it), on `StateCard`. The other parts stay
- Offers and schedule fail on their own, each with Try again. No network with a saved schedule: it shows, On my way too (F15)
- Read again: the board every 4 s, offers and schedule every 15 s, only in front; at once when Today or the app comes to the front.
  Minutes count from the last read
- Large text or narrow (`useRoomy`): a card's buttons go under each other, nothing is cut

## Where it lives

- `features/today` (new): `today.ts` (which parts, in order; the title's line), `TodayScreen`; `app/(tabs)/today.tsx` only renders it
- `features/board`: `needs-you.ts`, `techs.ts` (words, buttons, where a tap goes); `BusinessBoard` in thin parts. `BoardJobRow`, the board's own
  scroll and the `listUnavailableTechs` read go (`getBoard` has `available`)
- `features/tech-job`: `tech-today.ts`, `OfferCard`, `NextJobCard`, `LaterJobs`, `TakingJobs`. `TechOffers` and `offerRows` (offers from notifications) go
- `features/job-words` (new, plain `.ts`): what Jobs and Today both say, moved out of `features/search`: job title, late line, no tech line, length,
  money, `jobRowRoute`. No change on Jobs
- `features/my-schedule`: its door gives `useMySchedule`; `MyScheduleLink` becomes a `ListRow`
- `@jovi/ui`: nothing new (PR 873 is open there). `GroupCard`, `ListRow`, `Card`, `Button`, `EmptyRow`, `OutlineRows`, `StateCard`, `FormNote`. The round
  green check is a small part in `features/shell`

## Decisions (Autopilot default, small and reversible)

- **Commas, not dots**, as Jobs (B505) and the empty states: the same job reads the same on both tabs
- **"You're all caught up"** replaces "Nothing needs you right now": the later approved picture
- **"not sent to anyone yet"** where the picture says "no tech yet": the old board told the two apart, and it still fits one line
- **"10:30 AM"** where the picture says "10:30": one way to write a time
- **Offers come first for an owner who also takes jobs**, then their own next job: someone waits for that answer
- **Settle up opens the tech's balance screen**, where its confirm dialog is; nothing is sent from Today
- Two boards: each block starts with the business's name; one: no name
- The offer page, location views, Job actions and cancel sheets, My schedule keep their look (B354)

## Out of scope

Bax over an offer (B542), a tech adds a job (B436), the calendar and its code (B506, PR 878), closing a job for a tech, answering a question on the phone, an availability switch in Me.

## Touches

`apps/mobile/src/features/{today,job-words,board,tech-job,my-schedule,search,shell,calendar}`, `apps/mobile/src/app/(tabs)/{today,_layout}.tsx`,
`apps/mobile/src/app/calendar.tsx`,
`apps/mobile/src/features/new-job` (the sent toast), `apps/mobile/src/i18n/en.ts`, `apps/mobile/AGENTS.md`,
`packages/shared/src/contract/api-failure.ts` (`orRefused`), `packages/ui/src/index.ts` (exports `useRoomy`). Tables: none.
