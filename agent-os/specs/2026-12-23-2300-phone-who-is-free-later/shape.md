# Shape: the phone's New job shows who is free later (B567)

The follow-up of `../2026-12-23-2115-who-is-free-later/shape.md` (B499, #851): the web does this, the phone still says
"We check who is free when you send it." for every later time. Same route (`listTechsFreeAt`, `GET /v1/free-techs`),
same rules, the phone's own words and look (`../2026-12-23-1435-phone-new-job-short/`, `design/v4/ux-review/phone-new-job.png`).
**No API, contract or table change, no new screen or library.**

## When it is asked

Only when all of these are so: `job.assign`; the board is here (so `job.view_all`); Later today or Pick a day; All
free techs or One tech; a job type is picked and its shown length is valid; the time is later than now; the app is in
front. Pick a few techs keeps its own step after the job is made.

## What shows

| All free techs, later                                           | Under the choice                                                | Main button                | Sent after `createJob`            |
| --------------------------------------------------------------- | --------------------------------------------------------------- | -------------------------- | --------------------------------- |
| No job type or valid length yet, a past time, or failed/offline | "We check who is free when you send it.", as today              | "Send job to free techs"   | `only: "free"`, no ids, as today  |
| Asking                                                          | "Loading your techs…"                                           | "Send job to free techs"   | the same                          |
| Some free                                                       | nothing, as with Now                                            | "Send job to 2 free techs" | exactly those ids, `only: "free"` |
| Nobody free                                                     | "No tech is free then. The job will wait for you in Needs you." | "Create job"               | nothing                           |
| No board                                                        | "It goes to every tech who takes offers.", as today             | "Send job to free techs"   | no ids and no `only`, as today    |

- **Free ones**: the board's techs, in its order, without the caller, with `isFree` and `takesOffers` not false
- **One tech**: every tech stays, with "Free", "Free until 5:15 PM", "Busy then" or "Not taking offers" (busy wins).
  The clock is the business's. No answer yet, failed, or a tech not in it: the name alone, as today. A busy one can
  still be picked; `tech_busy` asks, as today
- The API decides: `sendOffers` skips who got busy since, and nobody left is 409 `no_techs` with its words of today

## Old answers

- Asked 250 ms after the last change of start or length, as on the web (Length can be typed)
- An answer counts only for the form's own start and length **now**, in what is drawn and again at the press. From the
  first change the old lines and count are gone, so a late answer for 2:00 can never count for 4:00
- Key `["newJob", "freeAt", businessId, start, minutes]`: another business is another key. `gcTime: 0`, `staleTime: 0`
  (the app's default is 30 s) and no `placeholderData`: going back to a time asks again
- Asked again every 60 s, as the board. A failed one drops the answer, also a 403 or 404
- When the chosen time passes, the form draws again and the answer goes. The press then says "Pick a time later
  than now", as today
- App in the back: nothing is asked and the answer is dropped, so an hour-old count never shows. In front: asked anew
- The draft does not change: an answer is never saved on the phone

## Files

Shared (`packages/shared/src/who-takes-it.ts`), moved from the web's `who.ts` and `hooks/use-who.ts`; the web uses
them and nothing a person sees there changes:

- `laterTime({ when, scheduledAt, minutes }, now)` gives `{ start, minutes }` or null; `minutes` undefined: no job type.
  It takes plain values, as the drafts differ
- `freeThen(others, then)`: the free ones of the table above
- `waitUntil(time, now)`: how long a timer waits for a UTC time, at most the longest one a timer can hold; null: none.
  From the web's `use-render-at.ts`

Phone (`apps/mobile/src/features/new-job`):

- `free-at.ts` (plain, tested in node, imports no shell or auth door): `freeAtOptions(businessId, asked, read)`, the query
  above; `answerFor(asked, answer)`, the answer only when it is for that time and length; `settleAfter(ms, run)`, which
  gives its stop
- `hooks/use-free-at.ts`: wires them to React and `useAppActive`
- `who.ts`: `WhoView` gets `later?: { techs: TechFreeAt[] | null; isAsking: boolean }`, read by `whoLine`, `whoNote`,
  `techRows`, `mainButton` and `sendTo`. Left out means not known
- `hooks/use-new-job.ts` adds it to the view; `submit` checks it against the draft it sends
- `i18n/en.ts`: one new line, `newJob.who.noneFreeThen`, the web's words. "Busy then" is `whoTakesIt.busyThen`

`dispatch-flow.ts` and `offerTo` already send ids for a later time; only a comment changes.

## Decided by autopilot (small, Edan can change)

- No names under All free techs: Now shows none either (B379, as in the picture). The count is on the button, and
  One tech shows who is free. The web lists them, as its Now does
- Coming back to the app shows "Loading your techs…" for a moment, and not an old count
- No job type yet: today's line stays, as on the web. The length is not known
- Failed or offline has no Try again: the send still works and it asks again within 60 s, as on the web
