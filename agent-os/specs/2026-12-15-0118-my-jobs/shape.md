# Shape: Tech's own jobs on the phone (B88)

## What B138 already gives

`GET /v1/my-schedule` lists my taken jobs (accepted, on the way, arrived) that **start** in
today plus 6 days, by each business zone, across my businesses. A direct-assigned job is
accepted with `tech_id` = me, so it already shows there. Missing for B88:

1. Rows don't open the job (B138 left it out while PR #166 was open; #166 is merged and
   `features/tech-job` has `/job/[jobId]` and `jobRoute`)
2. A taken job that started **before today** and is not closed (a "now" job from yesterday, a
   job left on "arrived" overnight) shows nowhere, so the tech can't find it without its offer

## Approach: app only, no API or DB change

- **Open**: each `AgendaRow` is a pressable that calls `onOpenJob(businessId, jobId)`.
  `MyScheduleScreen` takes `onOpenJob`; `app/my-schedule.tsx` wires it to
  `router.push(jobRoute(...))`. `jobRoute` is added to the `features/tech-job` door
  (`index.ts`, one export line). Features never import each other; the route file joins them
- **Earlier jobs**: a second query in `use-my-schedule` calls the existing
  `POST /v1/jobs/search` (`searchJobs`) with `statuses: activeJobStatuses`,
  `techIds: [my user id]` (from `useSignedIn`), `to: now` (UTC), `limit: 100`. The API already
  scopes each business by live actions and own jobs (B24). The app then keeps rows that:
  have `techId` = me, belong to a business in My schedule's `businesses`, and are not already in
  `jobs` (by id). Since the agenda covers today 00:00 onward, what is left started before today
- Each kept row becomes a `ScheduleJob`-like row: `day` = start's date in the business zone
  (`Intl`, the same zone helper the agenda uses for times), `scheduledAt` treated as past, so no
  reminder line. `address` null (should not happen for an own active job) shows as empty
- `agendaGroups` takes both lists; earlier days sort first by date and use the plain date title
  ("Wed, Dec 10"), the same header style the design uses for later days. **No new visual**: same
  rows, pills and headers as the approved Agenda design
- Earlier query: same 15 s refresh, `gcTime: 0` (addresses leave memory), and its failure or
  offline never replaces the agenda states (B138 owns them); last read is kept
- Empty: "No jobs scheduled" shows only when both lists are empty for the picked chip

## Touches

`apps/mobile/src/features/my-schedule`, `apps/mobile/src/features/tech-job/index.ts` (one
export), `apps/mobile/src/app/my-schedule.tsx`. No API, contract, migration or table.

## Decisions (autopilot, small and reversible)

- Earlier jobs live on My schedule, not a new screen: it is the tech's approved "my jobs" list
  and already linked from Today. No design exists for a separate "My jobs" screen
- Jobs after day 7 are left out (product spec F11 "today and week"); question for Edan
