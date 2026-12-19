# Acceptance: Unanswered offer alert (B22)

Sources: `reference/v0-acceptance.md` F2 ("A job not taken within the set time alerts the owner"),
product spec F2 and F17. Database lines become pgTAP in `supabase/tests/offer_alert.sql`; the
rest vitest.

## Database

- [x] Given an offered job whose newest offer is older than the set time, when the sweep runs, then each active member who may assign jobs gets one `job_not_taken` for that job, and no tech gets one
- [x] Given a job already alerted, when the sweep runs again, then nothing new is written
- [x] Given an offered job whose newest offer is newer than the set time, when the sweep runs, then no alert; a new offer to an old job also restarts the clock
- [x] Given a job that was accepted, assigned, canceled, or deleted, when the sweep runs, then no alert
- [x] Given a job whose offers were all declined and which is still offered, when the set time passes, then the owner is alerted
- [x] Given an owner who turned `job_not_taken` off, when the sweep runs, then they get none and nobody else is stopped
- [x] Given two businesses with late offered jobs, when the sweep runs, then each owner gets only their own business's alert and a disabled owner gets none
- [x] Given more late jobs than the sweep limit, when it runs, then it handles the limit and the next sweep gets the rest
- [x] Given the new functions, when their grants are checked, then only the API role runs the sweep, and a signed-in user cannot

## Sending

- [x] Given the sweep answers new alerts, when it runs, then each recipient gets one push with the job id
- [x] Given the push adapter fails for one recipient, when the sweep runs, then the others are pushed and the failure is logged and reported
- [x] Given the database fails, when the sweep runs, then it logs and reports and does not throw
- [x] Given the timer is started, when time passes, then the sweep runs every interval, and after stop it does not run again
- [x] Given the shared constants, when `OFFER_ALERT_MINUTES` is read, then it is 10 minutes (superseded by B93: 5 minutes, ADR 0018)

## Out of scope

- See `shape.md`
