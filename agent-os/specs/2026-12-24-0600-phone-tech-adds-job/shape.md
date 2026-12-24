# Shape: phone, a tech adds a job for a business (B436)

Slice of `../2026-12-22-2200-tech-web-accounts/` (approved by Edan, 2026-12-22): "A tech adds a job for an owner" and
points 1 and 2 of "The wrong business picked". Pictures in `design/v4/tech-accounts/`: `phone-add-job.png` (351:4086),
`phone-add-job-pick.png` (353:4104), `phone-add-job-undo.png` (353:4173).

**No API, contract, table or permission change.** B435 built it: `addOwnJob`, `undoOwnJob`, `suggestAddresses` and
`resolveAddress` for `job.add_own`. Rules: `../2026-12-23-0032-tech-adds-job/shape.md`.

**Built after PR 876 (B352) is merged**: it has the new Today, `JobSentToast shownIn` and `SENT_JOB_READS`, which this uses.

## Way in

- The "+" beside the tab bar, on every tab (today's bar). One rule in `new-job-action.ts`:
  `job.create` in any business: New job, as today, also for someone who works for others too (parent, "First release").
  Else `job.add_own` in any: `/add-job`, label "Add a job". Else no "+"
- `/add-job` is a sheet (`sheetOptions()`), with no params. Opened by someone with nothing to add for: an empty page, as New job

## The sheet, top to bottom

| Part     | Shows                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------ |
| Title    | "Add a job", "Draft saved" at its end, as New job, until the draft is gone                                               |
| Who for  | "Who is this job for?", a card per business (`Avatar`, name). Picked: one card with "Change", which shows them all again |
| Customer | Phone, Name, Address with suggestions once a business is picked                                                          |
| Job type | Chips of the picked business and its required fields. Nothing before the pick                                            |
| When     | Now, Later today, Pick a day, in the picked business's time zone                                                         |
| More     | "Add price or notes": optional fields, price, apt or gate, email, notes. No length, source or urgent (not in the API)    |
| Under it | After the pick: "It comes straight to you, with your usual share. They get a notice."                                    |
| Button   | "Pick a business first" (off), then "Add job for Bright Home Services"                                                   |

- **One business**: it is named under "This job is for", with no Change and no question
- **Which businesses**: `job.add_own` without `job.create` in the token, and in the schedule's answer, which is read live
- **Names and time zones** come from `getMySchedule` (it has `businesses[].name` and `timeZone`), the read Today holds
  already, with its saved copy when offline. Never `getBoard`: a tech can't read it
- **None left** in a list that loaded: "No business takes jobs from you right now.", not that it couldn't load
- Later today or Pick a day before the pick: no picker opens, a line says to pick a business first, for its time zone

## What the tech is never told

The form never calls `lookupCustomer`, `getBoard` or `getFreeTechs`, and has no "past jobs", "Same as last time", filled in name or address, or
"new customer" line. It shows only what they typed, Google's suggestions and the business's job types (any member may read those).

## Picking another business

- Phone, name, address, price, notes and email stay. Job type and custom fields go: they differ per business
- A picked time keeps its wall clock in the new zone: 5:15 PM stays 5:15 PM. The zone's name shows when the phone is in another one, as in New job
- The open job warning goes: it was about the other business

## Saving

- One press, one send: the flow refuses a second one while the first is on its way (not only React state). The job id is
  made with the draft, so the same id twice is one job (B435)
- **Saved**: the draft goes, success haptic, the sheet closes to the tab under it, which reads again as it comes to the front
- **400** `validation_failed`: the words at their fields, More opens when one is in it
- **409** `open_job_exists` (only their own job): "You already have an open job for this phone", the button is "Add it anyway"
  and sends `allowOpenJob`
- **409** `job_id_taken` (saved before, and not theirs any more): "This job was saved before and is not yours any more. Ask Bright Home Services."
  The draft goes, the button is "Done". Never a new id by itself: that would make the job twice
- **403, 404** (turned off, or left): "You can't add jobs for Bright Home Services any more." The draft stays, the session and the list are
  read again and the pick is cleared
- **No answer** (no network, or the API is down): "No connection. Your draft is saved; try again soon." It is never kept to
  send later by itself: the owner's notice and Undo go by the moment of the save, and the tech must know it was saved

### No answer, then something changed

The job may be saved as first typed, and the same id would answer that old job. So the draft remembers `sent: { jobId, businessId }`
before each send. Only an answer that proves the job is not there clears it: `open_job_exists`, or a 400 to the id's first send (the API checks
the fields before it looks for the id, so a second try's 400 proves nothing). After a 500, 502, 504, an answer that can't be read, 401, 403, 404
or 429 the job may still be saved, by this send or an earlier one, so `sent` stays.

1. Nothing changed since: the same id again
2. Changed (also the business): the draft gets a new id. The next press first sends `undoOwnJob` for the remembered one
   - 200 or 404: it is gone or never was. 403: they can't take it back any more, only that business can cancel it. The new one is sent
   - 409 `undo_too_late`: it is saved. "This job was already saved for Bright Home Services, as you first typed it. Open it on Today to check it."
     The draft goes, the button is "Done". No second job
   - No answer, or any other: nothing is sent, as above
3. The fields are locked while it is sent, also during that undo: what was pressed is what goes
4. Someone else signed in, or nobody, once the undo answered: the new job is not sent

Left open: the first send reaches the API only after its undo answered 404. For the same phone and business the open job check stops it;
else the tech sees both jobs on Today and B's owner can cancel one. Too rare for more code.

## Undo

- Above the tab bar: "Added for Bright Home Services" and Undo, for `UNDO_ADD_SECONDS` (10) from the answer. In the same place as
  "Job sent" (one store, so never two bars). Undo is sent once per press
- 200: "Job removed. What you typed is still in Add a job." for 4 s. The typed draft comes back with a new id and no business picked, unless a
  new one was started. The schedule, Jobs and the phone's saved copy of that job are cleaned (`shownIn`, `leaveSavedReads`)
- 409 `undo_too_late`: "Too late to undo. Ask Bright Home Services to cancel it." The job stays
- No answer: "No connection. Try again." with Undo, for 10 s more. The API decides if it is still in time
- The bar, its Undo and what was typed go when the person leaves (`onPersonLeaves`), and what was typed is held only while Undo can be pressed
- No customer name, phone or address in the bar or in a log

## The business's name after the save

- **Job page**: a row with its `Avatar` and name under the head card, as in `phone-wrong-business.png` without "Wrong business?" (B439)
- **Close the job**: the line under the title is "#1042, Bright Home Services"
- For jobs of a business the person works for (`job.add_own` without `job.create`). Name not read yet: no row, only the number

## The draft

One per person, not per business, as the pick can change. Same store as New job (`draft-store.ts`, key part `own`), so it
is in the secure store, goes after 24 h, at sign out, when someone else signs in and with a deleted account. Same shape, plus
`businessId`, `sent`, `refused` (a business turned them off, so none is named by itself, also once reopened) and `pickedZone`, the zone the time was picked in: with the pick gone (Undo, turned off), 5:15 PM still stays 5:15 PM
for the next business (null by default, so old drafts still open). A pick alone is no draft.

## Where it lives

In `features/new-job`, not a new feature: its form rules (`form.ts`, `when.ts`, `address-search.ts`, `draft-store.ts`) are plain files that must
stay testable in node, and the feature's door has screens. A second feature would copy them.

- New: `own-job.ts` (who for, parts, words, body, picking another), `own-job-send.ts` (send, undo first, answers), `hooks/use-own-job.ts`,
  `components/ForBusiness.tsx`, `screens/AddJobScreen.tsx`, `app/add-job.tsx`
- Reused: `useDraft`, `useAddressSuggestions`, `useJobTypes`, `CustomerRows`, `JobTypeRow`, `WhenRow`, `MorePart`. They take the few fields they
  use, not all of `NewJobForm`; `MorePart` hides length, source and urgent. New job must look and work the same
- `hooks/use-form-fields.ts`: what both forms' hooks do with fields and problems, taken out of `use-new-job.ts`
- `worksForBusiness` in `@jovi/shared` (`permissions.ts`): `job.add_own` without `job.create`; the web (B437) needs it too
- `sent-toast.ts`, `JobSentToast`: take what Undo sends and says, so both use them
- `features/my-schedule`: its door gives `useWorkBusinesses()` (id, name, time zone), from the read it has. No import circle: it imports only `auth` and `shell`
- `features/tech-job`: the business row and the close line. `features/today` does not change
- `@jovi/ui`: nothing new (PR 873 is open there). `SheetPage`, `GroupCard`, `ListRow` (`avatar`, `end`), `Input`, `ChoiceChips`, `Segmented`, `MoreRow`, `FormNote`, `Button`
- App size: cap 5,600,000 bytes, about 130 KB left. Planned: at most 20 KB. Measured: 25.7 KB

## Decisions (Autopilot default, small and reversible)

- **No offline queue**, as New job: see "No answer"
- **Undo gives the typed text back**: the wrong pick is why most press it, and the customer is on the phone
- **"This job is for"** with one business: the picture's question fits only a choice
- **The "+" is on all four tabs**, not only Today: the bar is one, and New job does the same
- **The time's button says "Change time"**: the business has a "Change" of its own in the same sheet
- **After a refusal no business is named by itself**, also when one is left: what was typed was meant for the other one
- **"Job removed." alone** when what was typed did not come back (a new draft was started, or the phone couldn't save it)
- **Email is in More**, not in the picture: the close needs it, and the parent spec says the tech may type it

## Out of scope

- "Wrong business?" and moving a job (B439). "Added by" for the owner (B438). Web (B437)
- An owner's "+" that also lists businesses they work for (after the pilot)
- "Your note" instead of "Note from the office" on a job they added: the job's answer doesn't say who added it. B439 needs that field too
- The business's name on Today's Later today rows (B352's page). A business logo: there is no such field, so initials

## Touches

`apps/mobile/src/features/{new-job,my-schedule,tech-job}`, `apps/mobile/src/features/shell/phone-shell.test.ts`, `apps/mobile/src/app/add-job.tsx`,
`apps/mobile/src/app/_layout.tsx` (one route), `apps/mobile/src/i18n/en.ts` (own keys), `apps/mobile/src/testing`, `apps/mobile/AGENTS.md`,
`packages/shared/src/permissions.ts` and `index.ts` (one function). Tables: none.
