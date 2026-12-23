# Shape: who is free at a later time, before the job exists (B499)

The gap named in `../2026-12-23-0017-web-new-job-short/shape.md` ("Differences from the pictures", #768):
Later today and Pick a day show no list and no count, as the API only knew who is free for a saved
job or for this moment. No table and no new screen: the rows and the button are those of Now
(`design/v4/side-panel/web-new-job.png`).

## Contract: `GET /v1/free-techs` (`listTechsFreeAt`, `job.assign`)

Query `{ businessId, start, minutes }`: a UTC time and 5 to 1440 whole minutes, nothing personal.
Answer 200 `{ techs: [{ techId, isFree, freeUntil, takesOffers }] }`, sorted by `techId`.

- **Who**: active members with `job.accept` (`identity.accepter_ids`), without the caller, as "everyone else" in
  `sendOffers`. Me needs no list
- **isFree**: `jobs.tech_busy_job_ids_at` finds nothing. That is the rule of `getFreeTechs`, `assignJob` and
  `sendOffers` with `only: "free"`, so the list and the send agree
- **freeUntil**: the `getFreeTechs` rule, the tech's next taken job that starts after `start` on the same
  business day, in the business's time zone. Null when none, or when not free
- **takesOffers**: false when the tech turned offers off (F17). Null without `job.view_all`, checked live (B149)
- **Least data**: no name, phone, job id, clash time, customer or address. New job has the names from the board
- Errors: 400 `validation_failed`; 401; 403 `permission_denied` (also when the right was lost after the token);
  404 `not_found` for another business. An empty team is 200 with `[]`
- A past `start` is not refused: nothing is saved, and `createJob` refuses it. New job never asks for one
- **It decides nothing.** `sendOffers` and `assignJob` check again on the saved job

## Database: `20261224050000_techs_free_at.sql`

- `dispatch.techs_free_at(business uuid, starts timestamptz, minutes integer) returns jsonb`: stable, definer,
  `search_path = ''`, 42501 without a live `job.assign`, execute for `jovi_api` only
- `jobs.tech_next_start(business uuid, tech uuid, starts timestamptz) returns timestamptz`: the door for `freeUntil`,
  granted to no one. `jobs.free_techs` keeps its own copy of the rule; a pgTAP test holds the two equal
- **Trap**: `tech_busy_job_ids_at` compares `o.id <> job`, so a null job makes every tech look free.
  Pass the all-zero UUID, with a comment
- No table or index: each tech's jobs are read through `jobs_business_tech_start`

## API (`modules/dispatch`)

`adapters/http/free-at.routes.ts`, `application/free-at.ts`, `adapters/db/free-at.repo.ts`, the port, the
module's `index.ts` and one mount line in `app.ts`. `modules/jobs` is not touched.

## Web (`features/new-job`)

Asked only when all of these are so: `job.assign` and `job.view_all`; Later today or Pick a day; All free techs
or One tech; a job type is picked and its shown length is valid; the time is later than now.

| All free techs, later                                         | Under the choice                                                | Main button            | Sent after `createJob`            |
| ------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------- | --------------------------------- |
| No time, job type or valid length yet, a past time, or failed | "We check who is free when you send it", as today               | "Send to free techs"   | `only: "free"`, no ids, as today  |
| Asking                                                        | "Loading your techs…"                                           | "Send to free techs"   | the same                          |
| Some free                                                     | them, "Free" or "Free until 5:15 PM"                            | "Send to 2 free techs" | exactly those ids, `only: "free"` |
| Nobody free                                                   | "No tech is free then. The job will wait for you in Needs you." | "Create job"           | nothing                           |
| No board (loading, failed, or no `job.view_all`)              | "It goes to every tech who takes offers.", as today             | "Send to free techs"   | no ids and no `only`, as today    |

- **Free ones**: the board's techs, in its order, without the caller, with `isFree` and `takesOffers`
- **One tech**: every tech stays, with "Free", "Free until 5:15 PM", "Busy then" (`jobs.who.busy`) or "Not taking
  offers" (busy wins, as with Now). No answer yet, failed, or a tech not in it: the name alone, as today. A
  busy one can still be picked; `tech_busy` asks, as today
- `only: "free"` and not `taking_offers`: this list already looked at the whole length. A tech who got
  busy since is skipped; nobody left is 409 `no_techs` and its words of today

### When the time changes fast

- Asked 250 ms (`SEARCH_DEBOUNCE_MS`) after the last change of start or length
- The key is `["newJob", "freeAt", businessId, start, minutes]`, and the list and count show only when the key is the
  form's own time and length **now**, not the debounced one. From the first key press they are gone, so a late
  answer for 2:00 can never count for 4:00. No `placeholderData`; `gcTime: 0`, so going back asks again
- Asked again every 60 s while the form is open and visible, as the board. A failed one drops the list
- A send takes what the button said at the press. Another business is another key

### Draft and calendar slot

- The draft does not change: an answer is never saved in the tab. A changed time keeps the picked tech
- A slot (B536) fills day, time and tech as before; the tech's line shows once a job type is picked

## Shared

`offerTo` in `who-takes-it.ts`: ids with `isLater` give `{ techIds, only: "free" }`; no ids and `[]` as today. The phone
sends no ids for a later time, so nothing changes there.

## Old tests this replaces

`who-gets-it.dom.test.tsx`: "Given a later time and the board read, then one `sendOffers` goes with `only: free` and no
ids…" (B501). It becomes the lines for "failed" and "some free". The fake API gets a default answer for the route.

## Decided by autopilot (small, Edan can change)

- No job type yet: today's line stays. The length is not known, and a guess could name the wrong techs
- Nobody free then: no offer is sent, as with Now. The one new sentence is Now's with "then"
- "Busy then" has no end time: Now says no time either, and the answer then needs no clash times
- Its own route in `dispatch`, not a `getFreeTechs` with no job: that answer is about a saved job

## Follow-up

**Phone New job has the same gap** (`apps/mobile/src/features/new-job/who.ts` `whoLine`, "We check who is free when you
send it."). It needs a read, states and words of its own, so it is a new row, on this route. Done in B567:
`../2026-12-23-2300-phone-who-is-free-later`.
