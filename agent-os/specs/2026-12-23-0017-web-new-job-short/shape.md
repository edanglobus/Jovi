# Shape: web New job, short form in the side panel (B380)

The B380 part of `../2026-12-22-2300-web-side-panel/` and the "Short New job form" lines of
`../2026-12-22-0900-ux-review/acceptance.md` (both approved by Edan 2026-12-22). Pictures:
`design/v4/side-panel/web-new-job.png` (short) and `web-new-job-more.png` (the rest open).
No API, contract or table change. The shared rules of the panel are the parent's.

## The form

`Drawer` from `@jovi/ui/web`, `modal`, 560 px, title "New job". In this order:

1. **Phone and Name** side by side. Known number: "4 past jobs, last $185.00" under Phone
2. **Address**, with the suggestions. "Same as last time" when it is the customer's last one
3. **Job type** chips: the first 4 in the API's order, then More, which shows the rest in place. The
   picked type always shows. 5 types or fewer: all of them, no More. Its **required** fields come under it
4. **When**: Now, Later today (a time), Pick a day (a day and a time)
5. **Who gets it** (`job.assign`): All free techs, One tech, Me (`job.accept`), Decide later
6. The link "Add price, notes or source", or the open part "Price, notes and source" with Hide

Footer: "Draft saved" or the last answer's words, Cancel, then the main button.

## Every part of today's drawer

| Today                                              | In the new form                                                        |
| -------------------------------------------------- | ---------------------------------------------------------------------- |
| Business: the first with `job.create`              | Same. There is no picker on the web today and none is drawn            |
| Name, Phone, lookup that fills empty fields        | Row 1, same rules (`customer.view`)                                    |
| Email, Apt note                                    | Open part                                                              |
| Address suggestions, `placeId`                     | Row 2, same rules                                                      |
| Job type list; loading, failed, empty              | Chips; the same three lines in their place                             |
| Custom fields                                      | Required: under Job type. Optional: first in the open part             |
| Price (`centsOfText`), the type's range            | Open part; the range is a line under it, "Usually $120 to $220"        |
| Length: 1 h, 1 h 30 min, 2 h, Other with minutes   | Open part: one list with the same choices; Other shows the minutes box |
| When, in the business's time zone                  | Row 4                                                                  |
| Urgent, lead source, Notes for the tech            | Open part, at the end                                                  |
| Send to free techs, Leave unassigned               | All free techs, Decide later                                           |
| "Tech share 35% (business default)" (B187)         | Open part, a line under Price and Length (`team.manage`)               |
| Open job warning, Create anyway                    | Top of the form, same rule                                             |
| Field errors, no connection, job made but not sent | Under each field; the footer's words, Try again or Done                |
| Draft in the tab, per person and business          | Same key and store. Cleared once the job is made and at session end    |

## The open part

Order: optional custom fields, Price and Length, tech share, Apt or gate and Email, Notes, "Where
did they find you?", Urgent. Closed at the start. It opens by itself when one of its fields has a
value in the draft (a picked length counts, the type's own length does not) or a problem. Hide keeps
the values and they are still sent; the link then reads "Show price, notes and source".
Opening moves the focus to its first field, Hide back to the link.

## Who gets it

The API can say who is free only for a job that exists (`getFreeTechs`) or for this moment
(`getBoard`, `techs`). So, with nothing worked out in the app:

| Case                                     | Shown                                                           | After `createJob`                                                                                        |
| ---------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| All free techs, Now, board read          | The free ones: `available`, `now` null, not the caller          | `sendOffers` with exactly those ids                                                                      |
| All free techs, a later time, board read | "We check who is free when you send it"                         | `getFreeTechs`, then `sendOffers` to those with `overlapMinutes` 0, not the caller, not off on the board |
| All free techs, no board, any time       | "It goes to every tech who takes offers."                       | `sendOffers` with no `techIds`                                                                           |
| All free techs, Now, no one free         | "No tech is free now. The job will wait for you in Needs you."  | nothing                                                                                                  |
| One tech                                 | Every tech but the caller, pick one; free or busy only with Now | `assignJob`                                                                                              |
| Me                                       | nothing more                                                    | `assignJob` with the caller's id                                                                         |
| Decide later                             | nothing more                                                    | nothing                                                                                                  |

- Main button: "Send to 2 free techs" with a count, "Send to free techs" without one, "Assign to
  Mike", "Pick a tech" (off), else "Create job". Without `job.assign`: "Create job" and no Who gets it
- `getBoard` needs `job.view_all`; it is read when the form opens and every 60 s while it is open
  and visible, under `["newJob", "board", businessId]`. Row words: "Free", "Free until 5:15 PM",
  "On a job now", "Not taking offers"
- The board fails: One tech says so with Try again; All free techs works as with no board
- No board (loading, failed, or no `job.view_all`): the API then offers to everyone but the caller who
  takes offers. There is no overlap filter then: a tech with a job at that time gets the offer too.
  `getFreeTechs` can't name them, as it also lists who takes no offers and one such id refuses the send
- A 400 on named techs means the board was old: it is read again and the offer goes once more, to
  those of them still taking offers. None left: "no tech is available"
- **Why the web names the techs, for now**: `sendOffers` has no "only free techs" mode, and one named
  tech who takes no offers makes it refuse the whole list. The API still decides and refuses. A
  planned follow-up moves this choice to the API: `sendOffers` sends to free techs only and skips
  those who take no offers. Then the web's filter and its second send go
- **Done in B501** (`../2026-12-23-1120-offers-free-techs-only/shape.md`): one `sendOffers` with `only`.
  The `getFreeTechs` row above, the 400 retry and the web's filter are gone
- Me or One tech with nobody to name: the job is made and the footer says it wasn't assigned
- While a send is on its way the form stays open: X, Escape, Cancel and Done do nothing
- `tech_busy`: a small dialog, Assign anyway (`allowOverlap`) or Decide later (the job stays, no tech)
- Offers and assigns act on the kept job: Try again sends only the step that failed, never `createJob`

## Drafts

`NewJobDraft` gets `techId` (null) and more values: `who` `free | one | me | none`, `when`
`now | today | scheduled`. An older draft still opens: `scheduled` is Pick a day. A kept `me` without
`job.accept` reads as `free`; a kept tech who is not in the list is not picked. A click on the dimmed
page does nothing; X, Escape and Cancel close and keep the draft.

## The door for "New job for this customer" (B469)

`useOpenNewJob()` from `features/ui` returns `(customer?: NewJobCustomer) => void`, with
`NewJobCustomer = { businessId, phone, name: string | null, address: string | null }`. The shell
keeps it while the drawer is open and passes `customer` to `NewJobDrawer`. As on the phone (B84):

- The form works in the customer's business; without `job.create` there it opens with nothing filled
- Phone, name and address replace the draft's, once per opening. What was typed for the
  earlier customer goes (Apt, Email, Notes, price, the job type's fields) and the job gets a new id:
  a gate code must never reach another customer's job. Job type, When, Who gets it and the rest stay.
  The lookup then runs as if typed
- Nothing goes in the URL. The button itself is B469's; `() => openNewJob()` stays the plain opening

## Differences from the pictures (the API does not send it)

- "1 job today" by each tech: no answer has it before the job exists, so it is left out
- Later today and Pick a day have no list and no count, for the same reason. Closing this gap needs a
  route "who is free at this time"; the parent leaves new API fields out, so it is a follow-up. Done in
  B499: `../2026-12-23-2115-who-is-free-later`

- No suggestions for the customer's last address: they would push the rows down with nothing to pick
- The picture has no line for Urgent, today's drawer does: "Techs see a red Urgent tag" stays

## Out of scope

- "1 job today" by each tech: backlog row B499 is the read for a chosen time
- Picking several techs by hand: the approved picture has One tech or All free techs
- Job type icons on the chips: the approved picture draws words only

## Files

- `NewJobForm.tsx` loads as its own file (first load budget, B484); the shell asks for it when the page is quiet
- `apps/web/src/features/new-job`: `NewJobDrawer.tsx` split by row, `MorePart`, `WhoGetsIt`, `form.ts`,
  a new `who.ts`, `when.ts`, `dispatch.ts`, `api.ts`, `draft-store.ts` unchanged, `hooks/`
- The door keeps `Card`, `Problem`, `LengthChips`, `inputStyle`, `labelText`, `note`, `chipText` and
  `lengthChipsFor`: Edit job uses them until B470. `features/jobs` is not touched
- `apps/web/src/features/ui/new-job-opener.ts` and its `index.ts`; `features/shell` `AppShell.tsx`
  (passes the customer, drops `OverPanel` round New job)
- `packages/ui/src/web`: `Segmented` `field` (B321: label, equal parts, full width), new `Select` (native, the
  `Input` look) and `ChoiceChips` (the phone's name and props), with stories. Tailwind reads only
  `packages/ui`, so these can't be classes in the app
- `apps/web/src/i18n/en.ts`, `apps/web/AGENTS.md`, `packages/ui/AGENTS.md`
