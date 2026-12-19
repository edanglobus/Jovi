# Shape: Owner cancels a job from Today on the phone (B220, B108 app side)

## Scope

B108 (`../2026-12-15-1700-cancel-taken-job/`) lets the owner cancel an accepted, on the way or
arrived job through `POST /v1/jobs/{jobId}/cancel` (reason required, tech notified, offer
closed, no money moves); B66 did the same for `new` and `offered` jobs. No screen calls the route
yet (B108 Out of scope: "A screen"). This item adds the phone side the approved design shows:

- **Job actions** sheet (`design/mobile/owner-companion-today-and-dispatch`, Job actions / Menu,
  Figma `20:420`; states in `states-today-and-dispatch`): tap an In progress or Later today job
  on Today. Title "{job type} · {tech}", status line, and the **Cancel job** option. The other
  two options (Call tech, Give to another tech) are other items
- **Why was the job canceled?** sheet (`design/mobile/job-flow`, Cancel job / Reason prompt,
  Figma `20:541`; states in `states-job-flow`): quick choices first (Customer canceled, Customer
  wasn't there, Price too high, Something else; the first is picked), an optional note, **Cancel
  this job** and **Keep the job**. Error and Offline cards from the states frames

Sources: product-spec F1 ("cancel needs a reason and notifies the tech"), 8.6 (Cancel job: owner
yes, tech no), F7 (owner's Today board); v0-acceptance (legal status order, every cancel in the
audit log); B108 and B66 specs.

## No API change

The route, body (`businessId`, `reason` 1 to 300 characters) and answer (`{ job, techNotified }`)
are B108's. No contract change, no migration, no `openapi.yaml` change.

## Words that differ from the design

The design frames were drawn for other cases, so a few words change to say only what is true:

- Job actions "Cancel job" subtitle: the design says the customer gets a text. No text goes to
  the customer on cancel (not in the product spec), so it says "Closes the job. No money moves."
- Reason sheet subtitle: the design is the tech's ("Bright Home sees your answer. Maria gets a
  text"). For the owner it says "{tech} is told the job was canceled." when the job has a tech
  who is not the signed-in person, and nothing else
- Error card: "Couldn't complete cancellation. Nothing changed. Try again." (a second cancel is
  safe: the API answers the canceled job, B108)

## App (`apps/mobile/src/features/board/`)

- `cancel.ts` (pure, tested): which rows open Job actions (`inProgress`, `later`; never
  `needsYou` or `closed`), whether Cancel job shows (`job.cancel` in that business, display
  only), the reason choices, `cancelReason(choice, note)` (choice words, then `: note` when the
  trimmed note is not empty; note at most 250 characters so the reason stays under 300),
  `toCancelInput(businessId, jobId, reason)`, `cancelHint(job, userId)` (tech name or none) and
  `cancelOutcome(result)` (`canceled` with `techNotified`, `done`, `gone`, `refused`,
  `offline`, `failed`)
- `hooks/use-cancel-job.ts`: `api.call(cancelJob, ...)` in a TanStack mutation; on any answer
  but `offline` and `failed` it reads the board again (`boardKey`). Nothing is queued offline:
  the owner sees the Offline card and sends again
- `components/JobActionsSheet.tsx`, `components/CancelJobSheet.tsx` (React Native `Modal`, like
  `calendar/components/SlotSheet.tsx`), `@jovi/ui` `Button`, `ChoiceChips`-style rows and
  `TextField`, `StateCard` for Error and Offline
- `BoardJobRow.tsx`: In progress and Later today rows become buttons (44 pt, screen reader
  label) that open Job actions; `BusinessBoard.tsx` holds the open sheet
- After a cancel: the sheet closes and one line under the board says "Job canceled. {tech} was
  told." (`techNotified`) or "Job canceled."; the board read again moves the job to Closed today
- `src/i18n/en.ts`: `board.actions.*` and `board.cancel.*` keys

The reason and note are personal (ADR 0011: `cancel_reason` is erased with B59): never logged,
never kept on the device after the sheet closes.

## Touches

- Folders: `apps/mobile/src/features/board`, `apps/mobile/src/i18n`
- Tables: none changed (`jobs.jobs`, `dispatch.job_offers`, `messaging.notifications` written by
  the B108 route)
