# Shape: Phone Owner job Edit job button and job type picker (B311)

B273 built the phone Edit job screen (`OwnerJobEditScreen`, `ownerJobEditRoute`) but left two
things for a design (its Out of scope): the button that opens it from Owner job, and changing the
job type on the phone. Edan approved both designs on 2026-12-21 (Figma section `251:8831`,
`design/mobile/new-close-photo-big-exports-invite-and-job-edits/`):

- `owner-job-job-detail-edit-job.png` (`252:8929`): Owner job gains an "Edit job" button under
  the Status, Price and Tech share card. "Shown until the job is closed."
- `owner-job-edit-job-job-type-picker.png` (`252:9008`): the job type card on Edit job opens a
  "Job type" sheet. "Tap a type to pick it; its usual length fills Length."

Phone app only. The API is done (B273): `editJob` takes `jobTypeId` with `customFields`, and a
length left untouched after a type change follows the new type.

## Routes (no new route, no contract change)

| Method | Path               | Access         | Use here                                         |
| ------ | ------------------ | -------------- | ------------------------------------------------ |
| GET    | `/v1/job-types`    | signed in      | the sheet's rows (New job's read, held 5 min)    |
| GET    | `/v1/jobs/{jobId}` | `job.view_all` | unchanged; `jobTypeId` marks the picked row      |
| PATCH  | `/v1/jobs/{jobId}` | `job.create`   | gains `jobTypeId` and `customFields: {}` on edit |

## Owner job (`features/owner-job`, design `252:8929`)

- `owner-job.ts` gains `editJobButton(job, businesses)`: `{ label, route }` for an open job (new,
  offered, accepted, on the way, arrived) when the person holds `job.create` in the job's own
  business (`job.businessId` looked up in the session's `BusinessActions`, so `job.create` in
  business A shows nothing on a job of B); else null. Display only; the API checks.
- `OwnerJobScreen` shows a full width `outline` "Edit job" button under the rows card; it pushes
  `ownerJobEditRoute(jobId, businessId)`. Coming back, Owner job refetches (B273).

## Edit job type picker (`features/owner-job`, design `252:9008`)

- `edit-job.ts` flow gains `pickJobType(type)`, the picked type in `view()` and the sheet's rows
  (`jobTypeRows(job, jobTypes, pickedId)`): the business's live types in pack order, each name
  and "Usually 1 h 30 min" (`lengthChipText` from `features/job-time`), the picked one marked.
  The job's own type row, when it is no longer live (an edited type is a new row, B112), shows
  first, as the web drawer's `jobTypeOptions` does.
- Picking another type closes the sheet, the card shows its name and "Job type · usually …", and
  Length shows its length (a chip, or Other · N min). Picking the same type changes nothing.
  The sheet's Cancel and a tap outside close it with no change.
- Sending, as the web drawer (B273 "Sending"): type changed sends `jobTypeId` and
  `customFields: {}`; Length untouched after it sends no `durationMinutes` (the API gives the new
  type's length); Length picked after it sends `durationMinutes`. A 400 with path `jobTypeId` or
  `customFields.<key>` shows under the job type card.
- New `components/JobTypeSheet.tsx` (React Native `Modal`, like `TechShareSheet`): title
  "Job type", helper "Picking a type sets its usual length. You can still change it.", radio
  rows, Cancel. Loading and failed reads show the owner-job state card words in the sheet.
- The job types come from New job's `useJobTypes` through the new-job door (same query key, one
  cache), never a copy.

## Decisions (autopilot, small and reversible)

- **Archived own type**: shown first in the sheet, as on the web (B273), so the picked mark is
  never lost.
- **Edit button style**: the design's outlined full width button (surface fill, hairline
  border, ink text) is no `@jovi/ui` `Button` variant yet: add variant `outline` there (with its
  story), not a one-off style in the screen.
