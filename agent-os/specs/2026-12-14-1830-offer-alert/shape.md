# Shape: Unanswered offer alert (B22)

## Scope

F2: "A job not taken within the set time alerts the owner" (product spec F2 and F17 `job_not_taken`:
"job not taken in X minutes"). When a job is still `offered` this long after its last offer was
sent, each person who may assign jobs in that business gets one `job_not_taken` notification and a
push, through the B21 `messaging.record` check (so the owner's category switch counts).

No route and no screen: the owner sees it in the center (B74 builds the screen).

## Design (autopilot, small and reversible)

- **No job queue exists, so the database is the queue**: the offers table already says when each
  offer was sent. A sweep asks "which offered jobs have waited long enough and were not alerted
  yet". Nothing to lose in a crash: the next sweep finds the job again
- **One DB function** `messaging.alert_unanswered_offers(waited_minutes, max_jobs)`: for each
  `offered` job (not deleted) whose newest offer was sent at least `waited_minutes` ago, records
  `job_not_taken` for each active member holding `job.assign`. Answers the new rows only. Run by
  the API as `jovi_api` with no caller (there is no person in a timer), granted to no one else
- **Once per job per owner**: unique index `(job_id, user_id) where category = 'job_not_taken'`,
  like the offer one. Two API instances sweeping at once cannot send it twice
- **A new send restarts the clock** (the newest offer counts): the owner just chose new techs
- **A declined offer is not an answer to the job**: the job is still not taken, so it alerts too
- **Who is the owner**: members whose role holds `job.assign` (`identity.permission_holder_ids`),
  not a role name (permissions check actions, not roles)
- **Set time**: constant `OFFER_ALERT_MINUTES = 10` in `@jovi/shared` (5 since B93, ADR 0018). Product spec says only
  "X minutes". Reversible: one number, no data, no env var (it is a product rule, not a
  deployment setting). A per-business setting later if Edan wants it (see Open question)
- **Timer**: `startOfferAlerts` in the API process sweeps every 60 s (`OFFER_ALERT_SWEEP_MS`),
  started in `server.ts`, stopped on SIGTERM. Errors are logged and reported, never crash the API.
  Limit: Cloud Run may throttle CPU between requests, so a sweep can run late. A real scheduler
  (Cloud Scheduler calling an internal route) is backlog B93, not needed for the pilot's tests
  (Done differently: B93 moved the sweep to pg_cron, `specs/2026-12-15-0724-offer-alert-cron`)
- **Push after commit** as in B21: the row is the source of truth, a failed push is logged
- **Audit**: new rows go through the existing trigger; actor is null (system)

## Out of scope

- Screen and text of the alert (B74), per-business set time, resending the alert if still
  untaken, smart "everyone after X minutes" (V1), the Cloud Scheduler route

## Open question for Edan

- Is 10 minutes the right "X"? Should the owner choose it per business (a setting)? Built with a
  default so the pilot is not blocked.
