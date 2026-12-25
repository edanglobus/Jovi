# Shape: the close photo sends whose job it was, a long tech name still saves a filter (B648, B649)

- **B648** (F3, web): the close form sends the tech it opened for as `techId` (B535), but its photo, which goes first, sends
  none. When the job went to Mike meanwhile, the photo lands on Mike's job and only then the close is refused
- **B649** (F7, F10, phone): "Save as" names a set after its picks: "Dani · cash". A tech's name may have 80 characters, a
  set's name 60 (contract and table), so the save gets a 400 and the person only reads that it failed

No API, contract, table or migration change: `startAttachmentUpload` takes `techId` since B577 (#899), answers 409
`job_tech_changed` before anything is signed, and saves no `techId`: it is only checked. Who uploaded comes from the session.

## The photo (web)

- `sendPhoto` (`finished-photo.ts`) also takes `techId` and puts it in the start body. `useCloseSend` passes `send.close.techId`:
  the same value the close sends, so the two never differ. A job read with no tech sends none, as its close
- 409 `job_tech_changed` at the photo is the job that moved on, not a failed photo. `useCloseSend` answers it as `closeOutcome`
  answers it for the close (`illegal_status_change`), so the rest is today's code: the job is read again, the form says the job
  changed and "Mike has this job now.", what was typed stays, the button is off. With the panel closed, the page's banner says it
- `attachment_id_taken` comes before the tech check in the API: a photo that had landed is finished, then the close is refused
- The form opened again for the new tech keeps the picked photo, as today, and sends it with the new tech's id

## The name (phone)

The default name is made in one place, `saveName` in `apps/mobile/src/features/search/search.ts`, for the toggle's label, the filter
sheet and Saved sets. The web saves no filters, so nothing goes to `@jovi/shared`.

- Only the tech's name is cut, so the rest stays: `Maximilian Alexander von Ho… · card · this month · canceled`
- At most 60 by `length` (as zod counts; the table counts fewer), "…" included. An emoji is never cut in half, and no space
  is left before the "…". A name that fits stays as it is
- The label shows the same cut name that is sent
- The filters hold the tech's id, so the list and the summary under the set still have the full name

## Our defaults

- Cut, not a longer limit: 60 stays in the contract and the table, and installed apps keep working
- Two techs whose names are the same up to the cut, with the same other picks, get one name, and the second save replaces the
  first. Two techs called "Dani" do that today; not changed here

## Other open PRs

- **#923** (merges first) changes `drill.ts`, `use-jobs.ts`, `jobs-page.tsx`: not touched here
- **#909** changes the `name` line of `saveFilters` in `contract/jobs.ts` and the tech line in `saveName` (`oneLine`). Leave both
  lines alone: a small function beside `saveName` cleans the tech's name with `oneLine`, cuts it by how much `saveName` is over
  60, and calls `saveName` again. Its two callers use the new one. The 60 is a constant in `search.ts`, held to the
  contract by a test
