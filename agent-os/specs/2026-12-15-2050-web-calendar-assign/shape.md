# Shape: Web calendar assign and move (B147, W2)

## Scope

The owner assigns a job not taken yet, or moves a taken job to another tech, from the web
calendar, and is warned before double booking (product spec F11 "overlap warning", F1 "direct
assign without accept"; v0-acceptance F2 "Direct assign gives the job to the tech with no
accept step", F11 "Assigning over an existing job shows an overlap warning"). Screens come only
from the approved design `design/web/calendar-week-and-assign/` (Assign tech / Drawer `188:9350`,
Tech busy `188:9559`, Move to another tech / Drawer `188:9768`, Assign tech / Error `188:10395`).

Web only. No API, contract or database change: every call already exists.

## Routes used (no change)

| Route                                     | Use                                                                                                              |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `GET /v1/jobs/{jobId}/free-techs` (B145)  | The drawer's tech list: free first, `overlapMinutes`, `freeFrom`, `freeUntil`, `clashes`, `current`              |
| `POST /v1/jobs/{jobId}/assign` (B13, B23) | Assign a `new` or `offered` job. Ends its open offers (`dispatch.assign_job`). 409 `tech_busy`, `job_not_open`   |
| `POST /v1/jobs/{jobId}/take-back` (B109)  | Move an `accepted` or `on_the_way` job to another tech (`techId` sent). 409 `tech_busy`, `illegal_status_change` |
| `GET /v1/calendar` (B104, B146)           | Read again right after a change, so the block shows in its new column                                            |

`allowOverlap: true` is sent only from the Tech busy dialog's "anyway" button.

## Which block opens what

| Job status               | Click opens                                                   | Button           | Call          |
| ------------------------ | ------------------------------------------------------------- | ---------------- | ------------- |
| `new`, `offered`         | Assign tech drawer ("Assign to")                              | Assign to {name} | `assignJob`   |
| `accepted`, `on_the_way` | Move drawer ("Move to another tech"), current tech marked Now | Move to {name}   | `takeBackJob` |
| `arrived` (since B234)   | Move drawer, as `accepted` (Edan on issue 333)                | Move to {name}   | `takeBackJob` |
| `done`, `canceled`       | Nothing                                                       | -                | -             |

Only when the shown business grants `job.assign` (actions from `useBusinesses`, as `viewAllBusiness`).

## Web layout (`apps/web/src/features/calendar`)

- `assign.ts`: plain logic, tested in node: which status opens which drawer, tech row text
  (Free, Free from, Free until, Overlaps N min, Now), the preview block, the busy dialog text and
  "Free at" chips, error code to banner reason
- `api.ts`: `readFreeTechs`, `assignTech`, `moveTech` through `getApi()` and `valueOrThrow`
- `hooks/use-assign.ts`: the free-techs query (key under `["calendar", businessId, ...]`), the
  assign or move mutation; on success it invalidates the calendar query
- `components/AssignDrawer.tsx` (on `Drawer` from `../ui`), `components/TechBusyDialog.tsx`,
  preview block drawn by `DayGrid` with the dashed look
- `CalendarPanel` gets the open job and drawer props, so it stays without hooks
- A small `Dialog` in `src/features/ui` if none fits (the web has no dialog yet), reused later
- Every word through `t()` in `src/i18n`

## Touches

- Folders: `apps/web/src/features/calendar`, `apps/web/src/features/ui` (new `Dialog` only),
  `apps/web/src/i18n`
- Tables: none. Contract: none
