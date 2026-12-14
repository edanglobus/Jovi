# Shape: Tech job screens: offer card, accept, status buttons (B15)

## Scope

F2 and F3 on the tech's phone. The tech sees an offer card (job type, urgency, time; never the
address or phone before accepting), accepts or passes, then moves the job on the way and arrived
with one big button. Offer, accept and on the way take 3 taps (product spec: "3 taps max").
Design: `design/mobile/job-offer/` (Offer / New), `design/mobile/job-flow/` (Job status / On the
way) and their state pictures in `technician-state-coverage-offline-and-stress-cases/`.

## Routes

| Method | Path                    | Access                              | Errors                                   |
| ------ | ----------------------- | ----------------------------------- | ---------------------------------------- |
| GET    | `/v1/jobs/{jobId}/work` | `job.update_status`, own active job | 400 `validation_failed`, 404 `not_found` |

- Query: `businessId`. Answer 200: `{ job: Job, jobType: { name, icon }, customer: JobContact }`.
  Read through `jobs.work_view(business, job)`, a definer function granted to `jovi_api`. It
  refuses (42501) a caller without `job.update_status` in the business, and answers `not_found`
  unless the job is the caller's own (`tech_id = auth.uid()`) and active (accepted, on the way,
  arrived). 8.6: customer details only on the tech's own active job (B25 adds the 24 hours after
  close). Works for direct assign too (no offer row)
- Used routes (no change): `getOffer`, `acceptOffer`, `declineOffer` (B13), `moveJobStatus` (B14),
  `listNotifications` (B21)

## Decisions (autopilot, small and reversible)

- **Where offers come from**: the tech's Today tab lists their `job_offer` notifications (B21,
  newest first, first page). A tap opens the offer screen, which reads the live offer state. An
  offer already accepted opens the job screen, so the tech can always get back to their job. A
  real "my jobs" list is the board/calendar work (B20, B23); a push tap opens the same screens
  once B73 lands (route `offer/[jobId]`)
- **Accept answers the job and customer**: the app keeps them in the query cache under the work
  view key, so the job screen shows at once; on reopen it reads `GET /v1/jobs/{jobId}/work`
- **Job taken**: 409 `job_taken` shows "Job taken" and a button back to Today (F2)
- **Pass** sends `decline` and goes back. A gone offer (404) shows "This offer is no longer
  open"
- **Next step button** (`features/tech-job/work.ts`): accepted → "I'm on my way"
  (`on_the_way`), on the way → "I've arrived" (`arrived`), arrived → "Close job" stays disabled
  until the close screen (B19). 409 `illegal_status_change` reloads the job and shows its real
  status
- **No GPS point yet**: the status call sends no location. F3 "location if allowed" needs
  `expo-location` and a permission explainer: row B87. The API already takes the point (B14)
- **No map, no distance, no countdown**: maps wait on the Maps key (B82), the offer area on B62,
  the offer timer on B22. The card shows job type, urgency and time only; Directions opens the
  phone's maps app with the address (`Linking`, no vendor SDK), Call opens the dialer
- **Message button** waits for customer SMS (B30, blocked): not shown
- **Times** show in the phone's own time zone: the business zone is not on the device yet
- **Business name** on the card needs names in the token or `GET /v1/me` (B80): not shown

- **Gone first**: a refetch that answers 404 keeps old data in TanStack Query, so the screens
  check "gone" before data (`screen-state.ts`) and the work view is dropped from memory when its
  screen closes (`gcTime: 0`): the address and phone never stay on screen after the job stops
  being the tech's (8.6)
- **Effects as plain functions**: what happens after Accept, Pass and a move (cache, navigation,
  read again) is decided in `offer.ts` and `work.ts` (`afterAccept`, `afterDecline`, `afterMove`)
  so the app's vitest suite can test it without a component runner

## Out of scope

- Close job screen (B19), offline outbox (B28), push (B73), owner job detail (B20)
- City or area and distance on the offer card (v0-acceptance F2 "city"): B62, needs structured
  addresses
- Customer SMS "on the way" with tech and business name (product spec F3): B30, blocked on the
  Twilio account
- "I'm on my way" opening Google Maps or Waze by itself (product spec F3): the Directions button
  opens the phone's maps app; a Google Maps or Waze pick comes with B82
- Cancel job / Reason prompt (job-flow design): a tech doesn't cancel (8.6); a customer who
  cancels is a close result, on the close screen (B19)
