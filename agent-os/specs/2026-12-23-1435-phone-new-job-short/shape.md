# Shape: phone New job, short form (B379)

Change 6 of `../2026-12-22-0900-ux-review/` ("Short New job form", approved by Edan 2026-12-22). Picture:
`design/v4/ux-review/phone-new-job.png` (Figma 331:3368). The web's half is
`../2026-12-23-0017-web-new-job-short/` (B380): same parts, same order, same rules. The parked redesign for
phone calls is not part of this. **No API, contract or table change, no new library.**

## The sheet

Title "New job" with "Draft saved" across from it. The rows scroll, the main button stays under them.

1. The Business row, only with 2 or more businesses (B80, not in the picture)
2. **Phone**. Known number: "Sarah Miller · 3 past jobs, last $180" under it. The open job warning goes here
3. **Name**, only while it is needed (below)
4. **Address** with its suggestions. "Same as last time" when it is the customer's last one
5. **Job type** chips: the first 4 in the API's order, then More. The picked type always shows. 5 or fewer: no
   More. Its **required** fields come under it
6. **When**: Now, Later today, Pick a day
7. **Who gets it** (`job.assign`): All free techs, One tech, Me (`job.accept`); under them two quiet links,
   "Pick a few techs" and "Decide later"
8. The link "Add price, notes or source", or the open part "Price, notes and source" with Hide

**Name**: the picture shows only the known customer. The field shows from the start, since most callers are new.
It folds into the line under Phone when the draft's name is the known customer's. "Change name" by that line, or
typing in the field, keeps the field open, so it never goes away under the owner's fingers.

**The open part**, in the web's order: optional custom fields, Price ("Usually $120 to $220") and Length, Apt or
gate, Email, Notes for the tech, "Where did they find you?", Urgent. Closed at the start. It opens by itself when
one of its fields has a value in the draft (the type's own length is not one) or a problem. Hide keeps the values,
they are still sent, and the link then reads "Show price, notes and source".

## Every part of today's form

| Today                                                        | In the new form                                                         |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Business row and sheet, last used business                   | Same                                                                    |
| Phone, Name, customer card                                   | Rows 2 and 3; the card becomes the line under Phone                     |
| Street, suggestions, `placeId`                               | Row 4, same rules                                                       |
| Email, apt note, price, length, source, notes, urgent        | Open part                                                               |
| Job type tiles; loading, failed, offline, empty              | Chips; the same lines in their place                                    |
| Custom fields                                                | Required: row 5. Optional: first in the open part                       |
| Now, Pick date & time, the zone's note and retry             | Row 6; both later choices use the phone's own picker                    |
| Send to all, Pick techs, Assign directly, I'll take it       | All free techs, Pick a few techs, One tech, Me                          |
| Assign directly's X                                          | Gone: press another choice                                              |
| Create anyway, busy dialog, Try again, Done, toast with Undo | Same                                                                    |
| "Draft saved automatically", "couldn't save"                 | "Draft saved" by the title; the failure in red over the button          |
| Close                                                        | Gone, not in the picture: pull down, Android's back, VoiceOver's escape |

## When

Now drops a picked time. Later today and Pick a day open the picker (time only, or day and time); `when`
changes only once a time is picked, so closing the picker keeps the last choice. Later today is always on the
business's today: near midnight the picker starts at 11:45 PM, never tomorrow. The picked time shows as a row
with Change. No zone: the picker stays shut, the note says why, and Now works, as today.

## Who gets it

| Choice                            | Under it                                                                                                             | Main button                           | After `createJob`                                    |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------- |
| All free, Now                     | nothing                                                                                                              | "Send job to 2 free techs"            | `sendOffers` with those ids, `only: "taking_offers"` |
| the same, 0 free                  | "No tech is free now. The job will wait for you in Needs you."                                                       | "Create job"                          | nothing                                              |
| All free, later                   | "We check who is free when you send it."                                                                             | "Send job to free techs"              | `sendOffers` with `only: "free"`                     |
| All free, no board (also loading) | "It goes to every tech who takes offers."                                                                            | "Send job to free techs"              | `sendOffers` with only `businessId`, as today        |
| One tech                          | every tech but the caller, one pick; "Free", "Free until 5:15 PM", "On a job now", "Not taking offers" with Now only | "Pick a tech" (off), "Assign to Mike" | `assignJob`                                          |
| Me                                | nothing                                                                                                              | "Create job"                          | `assignJob` with the caller's id                     |
| Pick a few techs                  | "You pick who gets the offer once the job is made."                                                                  | "Create and pick techs"               | today's Pick techs step, unchanged                   |
| Decide later                      | "The job will wait for you in Needs you."                                                                            | "Create job"                          | nothing                                              |

- With a quiet link picked, no part of the segment is picked. Without `job.assign`: no row 7, "Create job"
- The techs come from `getBoard` (`job.view_all`), the read this form already makes for the time zone: one read
  serves both, every 60 s while the app is in front. Failed, loading or no `job.view_all` is "no board"
- One tech with no board: "We couldn't load your techs." and Try again. Without `job.view_all` One tech shows only
  for a tech kept from a calendar slot
- A slot's tech opens as One tech with that name picked, also before the board answers. If the board answers
  without them, nobody is picked. A slot of the caller opens as Me
- "Who should take it?" (B377) needs a made job (`getFreeTechs`), so its sheet can't be used here. Its shared file
  `who-takes-it.ts` gets the board's rules, and its row look (Avatar, name, line) is used for the techs

## Drafts

Same key, store, 24 h and wipes (B489). `when` gets `today`, `who` gets `none`; every other name and value stays,
so every saved draft opens: `scheduled` is Pick a day, `assign` is One tech, `all`, `pick` and `self` keep their
meaning. No version step.

**New job from a customer card**: when the number is another customer's, the web's rule also holds here: apt note,
email, notes, price, custom fields, source and Urgent go (they tell of the old call), and the job gets a new id. Phone only. Today the last customer's email would be saved
on this one, and in the short form nobody would see it. Same number: all of it stays.

**Another number typed in the form**: once it is a full number, the name and address the last known customer filled
in go, with the apt note of that address. What the owner typed stays. A job already sent (the draft keeps `sentFor`,
its number) gets a new id: with no answer it may be made, and the API answers an old id with the old job.

## Shared with the web

New `packages/shared/src/new-job.ts`, moved from `apps/web/src/features/new-job` and used by both apps. The web's
behavior and words do not change:

- `whenChoices`, `When`, `todayIn(now, timeZone)`
- `hasMoreValue`, `hasMoreProblem`, `requiredFields`, `optionalFields`
- `shownJobTypes(types, picked, showAll)`
- `fillFromCustomer({ name, address }, customer)`, `isLastAddress(address, customer)`

In `packages/shared/src/who-takes-it.ts`: `techsOf(boardTechs, me)` (others, free now) and
`offerTo({ freeTechIds, isLater })`, which gives `{ techIds, only }`, `{ only }`, `{}` or null for nobody.

They take plain values, not a draft: the two saved drafts use other names (`street` and `address`,
`customerEmail` and `email`), and renaming them would lose saved drafts. For the same reason `formProblems` and
`toCreateBody` stay in each app. Words stay in each app's `en.ts` (`constants-and-text.md`), equal to the web's
where both have them; "Send job to 2 free techs" follows this picture.

## Files

- `packages/ui/src/components`: `SheetPage` gets `titleEnd?`, `footer?` (stays over the keyboard) and
  `keyboardShouldPersistTaps`; `ChoiceChips` gets `more?` like the web's and the v4 look (same props, so the
  other screens that show it get the look too); `Segmented` takes `value={null}` for none picked and `field` (the web's: the label over it);
  `ListRow` gets `picked?` (one choice of a list), `Input` gets `hintEnd?` ("Change name"); new `MoreRow`
  with the props of the web's `DrawerMore`. Stories and pictures for each, and rows in `AGENTS.md`
- `apps/mobile/src/features/new-job`: `NewJobScreen.tsx` keeps only the route params, the business choice and the
  Pick techs step. `components/NewJobForm.tsx` puts the rows in order; one file per row (`CustomerRows`,
  `JobTypeRow`, `WhenRow` with `TimePicker`, `WhoRow`, `MorePart`, `NewJobFooter`). Plain rules in `form.ts`, `when.ts`, `who.ts`,
  `assign.ts`, `dispatch-flow.ts`, `customer-chip.ts`. `zone-read.ts` and its hook read zone and techs
- Goes: `WhoGetsIt`, `JobTypeTiles`, `CustomerCard`, `WhenField`, and words nobody uses
- `LengthChips` stays on the door for Edit job and gets the v4 `Input`

**Room for B436** (a tech adds a job; nothing built for it): `NewJobForm` knows no route, business list or role.
It gets `form` and shows Who gets it only when `form.who` has options. The zone and the techs come from one hook.

## Decisions (small, can be changed)

- "Decide later" and "Pick a few techs" are links: 5 parts don't fit 320 px, and the picture has 3. Decide later
  is new on the phone, as on the web
- All free techs no longer asks a busy tech, by its name and the picture's count; Pick a few techs still can
- The sheet stays at full height (the picture shows 82%): the keyboard takes half of it
- No names under All free techs, as in the picture; the count is on the button
- The Pick techs step, the business sheet and the busy dialog keep their look (B354)
- A known customer with no past job keeps the Name field: "New customer" has no name in it
- The Name field stays from its first touch, not only from typing: a late lookup must not take it away
- "Draft saved" shows only when something is typed
- While the board loads the button is not held: the line says every tech is asked, and that is what is sent
- A kept choice the person may not make is sent as the button shows it, All free techs
- Offers the API refused (400) with Pick techs closed: the made-job note with Try again, as with no connection
- A failed board read with an old answer counts as no board, as on the web
- New job from a customer card over a draft with no phone yet: what was typed goes too, but the job id stays
- The web's "Tech share 35%" line is not added: the phone never had it and it is not drawn

## Out of scope

- Who is free at a later time before the job exists (B499, done on the phone in B567: `../2026-12-23-2300-phone-who-is-free-later`); a tech adds a job (B436)
- Edit job's form; any change to the web's look, words or behavior
