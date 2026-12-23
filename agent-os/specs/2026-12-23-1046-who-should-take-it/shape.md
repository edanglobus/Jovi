# Shape: "Who should take it?" on the phone (B377)

Change 2 of `../2026-12-22-0900-ux-review/` (approved by Edan 2026-12-22). Picture:
`design/v4/ux-review/phone-assign-tech.png` (Figma 331:3092). The web has the same thing in its job
panel (`../2026-12-23-0011-web-side-panel-job/`): same rules, not its screens.

**No API, contract or table change.** Reads: `getFreeTechs`, `getJobDetail` (job type, who has the
offer, who declined, who took it), `listUnavailableTechs`. Writes: `assignJob`, `sendOffers`.

## The sheet

1. "Who should take it?", then "Kevin Brooks · Car key · 3:00 PM, about 1 hr". No name (no
   `customer.view`, erased, never saved): starts at the job type. Another day: "Dec 24, 3:00 PM".
   A "now" job: "now, about 1 hr"
2. One row per tech, free first, else in the API's order (`getFreeTechs`)

| Tech                                  | Line                                                                   | Button             |
| ------------------------------------- | ---------------------------------------------------------------------- | ------------------ |
| Free                                  | "Free at 3:00 · 1 job today" ("Free now", "no jobs today", "that day") | Assign (secondary) |
| Busy                                  | "Busy 2:30 to 4:00 PM", warning color                                  | Assign (tertiary)  |
| Takes no offers (B149)                | the same line + " · takes no offers"                                   | Assign             |
| Has the offer, declined, just refused | the same line + the web's words                                        | Assign             |

3. "Offer to the free tech", "Offer to both free techs", "Offer to all 3 free techs". Nobody to offer
   to: no button, and "No free tech can get an offer. You can still assign one."
4. "Assign gives it to one tech now. An offer goes to the first who accepts."

## Rules

- **Free**: `overlapMinutes` 0 and not `current`. The API decides, with the calendar's overlap check
- **Who gets the offer**: free, and not the person themselves, not declined, not refused in this
  sheet, and takes offers. Sent as `techIds`. The web's rule plus the last part, which the web
  only learns from the API's 400
- **Takes no offers** stops offers only: `assignJob` gives them a job, as today
- **Assign** is sent with `allowOverlap: false`. A 409 `tech_busy` opens the overlap question; only
  "Assign to Dani anyway" sends `allowOverlap: true`. The list reads again behind it. The app never decides a clash by itself
- **One call at a time**: while one is on its way every button is off, and the pressed one spins.
  After a success they stay off until the sheet is gone, so a fast second tap can't send again
- **It worked**: success haptic, "Assigned to Carlos" or "Offered to 2 techs" read aloud, the sheet
  closes, and every read on screen runs again (`invalidateQueries()` with no key, so this feature
  imports no opener and the doors make no circle)
- **Swiped away while sending**: the call goes on. A failure then shows one alert that names the job,
  never a tech (the web's `lateFailure`, B443)

## States

| State               | When                                          | Shows                                                                       |
| ------------------- | --------------------------------------------- | --------------------------------------------------------------------------- |
| Loading             | first read                                    | "Loading techs…"                                                            |
| No techs            | `techs` is empty                              | "No tech can take jobs yet."                                                |
| Nobody free         | every tech is busy                            | the list, no offer button, the line in 3                                    |
| Failed              | free techs or job detail failed               | "Couldn't load the techs." and Try again                                    |
| Offline             | the same, `isOffline`                         | "You're offline" and Try again                                              |
| Taken               | detail is past `offered`, or 409 job_not_open | "Mike has this job now." (no name: "This job was already taken.") and Close |
| Closed              | detail is done or canceled                    | "This job is closed." and Close                                             |
| Gone                | 404 or 403, or no `job.assign`                | "This job is no longer there." and Close                                    |
| Call failed         | other codes, no answer                        | the list stays, a red line over the offer button; no answer: Try again      |
| A tech can't get it | 400 on `techId` or `techIds.<n>`              | the list reads again; refused techs are marked and left out                 |

`listUnavailableTechs` failing only drops the marks, as on New job.

## Where it lives

- **Sheet**: a route, `app/who-takes-it/[jobId].tsx`, with the shell's `sheetOptions([0.6, 1])`. That
  is the repo's rule for sheets (B351): the phone draws it, so drag, Android back, the screen reader's
  escape and Reduce Motion are the phone's own. No second sheet made of `Modal`
- **`SheetPage` in `@jovi/ui`** (new, story and visual picture): `title`, `subtitle?`, `children`,
  `note?`, `bottomInset`. Scrolls by itself. Its inside is `GroupCard`, `ListRow`, `Button`,
  `FormNote`. The overlap question is today's `Dialog`
- **`features/who-takes-it`** (new), one door: `whoTakesItRoute(job, businessId, actions)` (the
  route, or null when the button must not show) and `WhoTakesItScreen`. The screen is required on
  first render (as `owner-job`), so plain `.ts` files can use the door. B352, B505, B506 call only this
- **`@jovi/shared` `who-takes-it.ts`**: `waitsForTech(status)`, `freeFirst`, `freeToOffer`,
  `refusedTechIds`, moved from `apps/web/src/features/jobs/{assign,resend}.ts`, which use them from
  there. No change on the web. Words stay in each app's `en.ts`, as `help.ts` does

## Where it opens

Today and Jobs have no assign button now, so nothing is replaced. The button shows for `new` and
`offered` jobs, with `job.assign` and `job.view_all` (the detail read needs it; today only the owner role
has either, and it has both). Display only: the API checks each call.

- **Today**: "Assign" on a "Needs your attention" card (`BoardJobRow`)
- **Jobs**: "Assign" at the end of the row. The rest of the row still opens Owner job: only from there
  can the owner edit the job or its share. The two sit side by side, never one button in another

## Small choices, easy to change

- "when tapped" in the parent spec is a tap on Assign, as drawn in `phone-owner-today.png`
- The words follow the phone picture ("Free at 3:00", "Offer to both free techs"); the web says
  "Free until 5:15 PM" and "Send to 2 free techs"
- No Undo after an offer here; New job's toast keeps its own
- `whoTakesItRoute` gets the person's whole permission map, not one business's actions, so it can't be asked
  with another business's rights
- After a swipe away, a success only reads the screens again: closing once more would take away the
  screen under the sheet
- A 409 `job_not_open` hides the list at once ("This job was already taken."); the name comes with the next read
- A failed offer or assign that names a tech reads "That tech can't take jobs now", for both calls
- Today's and Jobs' Assign is their v3 button (`LegacyButton`) until B352 and B505
