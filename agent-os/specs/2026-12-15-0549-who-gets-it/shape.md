# Shape: New job "Who gets it" (B79)

## Scope

The last F1 field of New job and the first F2 step from the phone: Who gets it with four
options (Send to all, Pick techs, Assign directly, I'll take it), the button back to "Send
job", the Pick techs sheet, and the "Job sent · Offered to 3 · waiting" toast on Today. The job
is created first (B12), then the chosen option is sent for it ("after create"), so the tech
list comes from the job's own `getFreeTechs` and no new route is needed.

Sources: `reference/product-spec.md` F1 ("assign (send to all, pick techs, direct assign without
accept, or 'I'll take it'). Primary button 'Send job', then the job card with live status"), F2
("Owner picks one tech, several, or all"), `reference/v0-acceptance.md` F2 ("Direct assign gives
the job to the tech with no accept step", "A disabled tech gets no offers").

Design (approved 2026-12-13): `design/mobile/owner-companion-new-job/` (Full form: Who gets it,
Send job; Pick technicians / Selection; Today / Job sent), `design/mobile/states-new-job/`
(Pick technicians: Empty, Loading, Error, Offline, Long content).

## Routes

None new or changed. Mobile only. Uses:

- `POST /v1/jobs` (`createJob`, `job.create`)
- `POST /v1/jobs/{jobId}/offers` (`sendOffers`, `job.assign`): no `techIds` = everyone who can
  accept except the caller; `techIds` = only them. 201 `{ job, offers }`; 400
  `validation_failed` (path `techIds.<n>`: not an active member who can accept, or unavailable),
  409 `no_techs`, 409 `job_not_open`, 404 `not_found`
- `POST /v1/jobs/{jobId}/assign` (`assignJob`, `job.assign`): `techId` (own id = "I'll take
  it"), `allowOverlap`; 409 `tech_busy`, 409 `job_not_open`, 400 `validation_failed`
- `GET /v1/jobs/{jobId}/free-techs` (`getFreeTechs`, `job.assign`, B145): techs who can take
  jobs, free first, with `overlapMinutes` and `clashes`

## Decisions (autopilot, small and reversible)

- **Options and default**: the four rows of the Full form, Send to all selected by default (as
  designed). The choice is kept in the draft (`who: "all" | "pick" | "assign" | "self"`); an
  older draft without it loads as `assign` when it has `assignTo`, else `all`
- **Who sees it**: the section and "Send job" only with `job.assign` in the job's business.
  Without it the button stays "Create job" and only Create job is sent (B12, unchanged).
  "I'll take it" shows only when the person can also take jobs there (`job.accept`)
- **Assign directly**: shown when the draft holds a tech (calendar slot, B137), selected, with
  the name and X. The X goes back to Send to all. Without a kept tech the row is not shown:
  no approved screen picks one tech for a new job (needs Edan, see Out of scope)
- **Send order**: Create job, then the option's call with the new job's id. The created id is
  kept, so Try again sends only the offers or the assign, never a second job. The draft clears
  once the job is created (B12)
- **Pick techs is a step of the same sheet**, shown after Create job succeeded: title "Pick
  techs", "Only these techs get the offer. First to accept takes it.", one row per tech from
  `getFreeTechs` without the caller (they have "I'll take it") and without `current` techs.
  Nobody is ticked at first; the button reads "Send to 1 tech" / "Send to N techs" and is off
  at 0
- **Row second line**, from `getFreeTechs` only: no overlap = "Free now" (now job) or "Free
  then" (scheduled job); overlap = "On a job · done about 3:30" (end of the last clash, business
  time zone, `formatTime` without period as designed)
- **Closing Pick techs** (X): no offer is sent, the job stays new and the sheet closes to Today
- **Toast**: after offers are sent (Send to all or Pick techs), New job closes to Today with the
  number of offers; Today shows "Job sent · Offered to 3 · waiting" (`offers.length`) for 4 s.
  After an assign or I'll take it, New job closes as after B137 (no toast)
- **I'll take it and `tech_busy`**: the overlap dialog shows with "You" words ("You're busy
  then", "You have another job then.", "Take it anyway"); "anyway" sends `allowOverlap` true

## Out of scope (needs Edan or later items)

- Assign directly without a calendar slot tech: no approved screen picks one tech for a new job
  (Pick techs is multi-select and sends offers). Needs Edan
- Undo on the Job sent toast: cancel needs a reason (F1), so what Undo does is a product call.
  Needs Edan
- Distance ("1.2 mi away") and "Off today" on Pick techs rows: `getFreeTechs` has no location or
  availability. Later (needs a route change)
- Today card "Choose a tech" and "Resend" (owner board, later item); live "offered to 3 techs"
  on the card is the board's own read
- Business picker (B80), edit and cancel (B85), web New job
