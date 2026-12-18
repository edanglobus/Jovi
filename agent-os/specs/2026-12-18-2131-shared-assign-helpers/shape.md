# Shape: Shared assign helpers for web calendar and job drawer (B263)

## Scope

Refactor, no behavior change. B255 (PR 390) gave the job drawer its own copy of the calendar's
assign helpers because B228 was changing `features/calendar` at the time ("sharing is a
follow-up", header of `features/jobs/assign.ts`). Both are merged now, so the plain helpers move
down into `features/ui` (one door, `index.ts`) and both features use them. Sideways imports
(jobs from calendar) stay forbidden.

## What moves to `apps/web/src/features/ui/assign.ts` (plain, node tested)

| Helper                                  | Today                                                                                   |
| --------------------------------------- | --------------------------------------------------------------------------------------- |
| `timeLabel(minute)`                     | `calendar/calendar.ts` `timeLabel`; jobs' private `timeText`                            |
| `timeText(at, timeZone)`                | jobs' private `timeText`; calendar `timeLabel(minuteOf(...))`                           |
| `rangeText(start, minutes, timeZone)`   | both `assign.ts` files (same words)                                                     |
| `techRow(tech, { timeZone, jobs })`     | both; calendar names a clash job it shows, jobs passes no jobs                          |
| `techRows(techs, timeZone, jobs = [])`  | jobs `techRows` (free first); calendar keeps the API order                              |
| `mainButton(kind, pickedName)`          | both; jobs is always `"assign"`                                                         |
| `busyText({ tech, techs, job, ... })`   | calendar `busyDialog` (title, body, free at, free techs); jobs `busyText` (title, body) |
| `isNetworkFailure`, `assignErrorReason` | both, identical                                                                         |
| `failureView(failure, retry)`           | the "Couldn't assign the job" banner view built in both hooks                           |

Words keep their `calendar.assign.*` i18n keys: no copy change. `TechRow` gains `id` for the
calendar too (extra field, nothing shows it). Calendar-only helpers stay in `calendar/assign.ts`
(`drawerKind`, `whenLine`, `lengthText`, `drawerNote`, `anywayLabel`, `previewBlock`,
`headerLine`, `customerLine`); jobs-only ones stay in `jobs/assign.ts` (`chooseTechShown`,
`busyButtons`).

## How each feature uses it

- `calendar/calendar.ts`: `timeLabel` re-exported from `../ui` (the grid keeps its name)
- `calendar/assign.ts` and `jobs/assign.ts`: re-export the shared helpers under the names they
  have today, so components and hooks keep their imports. Wrappers only where a signature
  differs: calendar `busyDialog` (from `busyText`), jobs `mainButton(pickedName)` and
  `busyText(tech, free)`
- Hooks keep their own state (`use-assign.ts`, `use-choose-tech.ts`): their query keys, cache
  rules and tech_busy rule differ on purpose; only `failureView` is shared

## Routes, tables

None. No API, contract or migration change.

## Defaults

- A wrapper whose signature differs is proven shared by equal output, not by `toBe`
- The list loading/error state stays per feature: calendar shows error after a failed re-read,
  jobs keeps the last list; sharing it would change one of them
