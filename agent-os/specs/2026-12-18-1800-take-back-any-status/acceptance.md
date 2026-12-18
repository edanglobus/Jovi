# Acceptance: Take back or reassign a job at any open status (B234)

Sources: Edan's answer on #333 (2026-12-18); backlog B234; B109 spec
`../2026-12-15-1947-take-back-job/`, B147 spec `../2026-12-15-2050-web-calendar-assign/`, B233
spec `../2026-12-18-1600-undo-job-sent/`; `reference/product-spec.md` F1 (direct assign), F17
("change or cancel on my job", categories the user picks, quiet hours); v0-acceptance F2, F3;
approved design `design/web/calendar-week-and-assign/` (`188:9350`, `188:9768`). Database lines
are pgTAP in `supabase/tests/take_back_any_status.sql`; API lines vitest in
`apps/api/src/modules/dispatch/`; web lines node tests of `apps/web/src/features/calendar/assign.ts`.

## Database

- [ ] Given an arrived job, when the owner takes it back with no tech, then it is `new` with no tech and no `accepted_at`, with one event arrived -> new by the owner, and the old tech's accepted offer answers `taken`
- [ ] Given an arrived job, when the owner reassigns it to another tech, then it is `accepted` with the new tech, with one event to `new` and one from `new` to `accepted`, both by the owner
- [ ] Given an arrived job, when the owner takes it back or reassigns it, then the old tech gets one `job_changed` notification and one `NotificationSaved` outbox row
- [ ] Given an arrived job, when the owner asks for the tech who already holds it, then it comes back unchanged with no event and no notification
- [ ] Given a taken job, when the owner reassigns it to another tech, then the new tech gets one `job_changed` notification and one outbox row, and the answer says both techs were told
- [ ] Given a taken job, when the owner takes it back to Unassigned, then the answer says no new tech was told
- [ ] Given a taken job, when the owner reassigns it to themselves, then no notification is written for the owner
- [ ] Given a new tech who turned `job_changed` off, when the owner reassigns to them, then it succeeds, they get no notification and the answer says the new tech was not told
- [ ] Given a new tech inside quiet hours and a non-urgent job, when the owner reassigns to them, then the center row is written and no outbox row
- [ ] Given a new or offered job, when the owner assigns it directly to a tech, then that tech gets one `job_changed` notification and one outbox row, and the answer says the tech was told
- [ ] Given a new job, when the owner assigns it to themselves ("I'll take it"), then no notification is written and the answer says no tech was told
- [ ] Given a tech who turned `job_changed` off, when the owner assigns a job to them, then it is assigned, no notification is written and the answer says the tech was not told
- [ ] Given a direct assign refused as busy, bad tech or not open, when it is answered, then no notification is written
- [ ] Given an offered, done or canceled job, or a `new` job with a tech asked, when the owner takes it back, then the answer is illegal and nothing changed (B109, still)
- [ ] Given an arrived job, when its tech hands it back, then it is still refused (B115 unchanged)
- [ ] Given an arrived job, when the owner pulls it back, then the answer is still illegal (B233 unchanged)
- [ ] Given the move arrived -> new outside `jobs.take_back`, when it is tried as the database owner, then it is refused

## API

- [ ] Given an arrived job, when `POST /v1/jobs/{jobId}/take-back` is sent with no `techId`, then the answer is 200 with the `new` job, `techNotified` true and `newTechNotified` false
- [ ] Given a reassign, when the database says both techs were told, then the answer is 200 with `techNotified` and `newTechNotified` true
- [ ] Given a take-back where only the new tech was told, when the use case runs, then it asks the outbox to deliver once
- [ ] Given a direct assign, when the database says the tech was told, then the answer is 200 with `techNotified` true and the outbox is asked to deliver once
- [ ] Given a direct assign where no tech was told, or a refused assign, when the use case runs, then it does not ask the outbox to deliver

## Web notes

- [ ] Given an `arrived` job block, when the owner with `job.assign` clicks it, then the Move drawer opens
- [ ] Given the assign drawer of a `new` job and Dani picked, when the note shows, then it reads "Dani gets a push right away."
- [ ] Given the assign drawer of an `offered` job and Dani picked, when the note shows, then it reads "Assigning ends the open offer. Dani gets a push right away."; with no tech picked, "Assigning ends the open offer."
- [ ] Given the move drawer of a job held by Dani and Mike picked, when the note shows, then it reads "Dani and Mike both get a push. The customer is not messaged."; with no tech picked, "Dani gets a push. The customer is not messaged."

## Permissions

- [ ] Given the tech who holds an arrived job, when they take it back, then it is refused (42501) and the job is unchanged
- [ ] Given the owner of business B, when they take back an arrived job of business A, then the answer is not found and A's job and techs get nothing
- [ ] Given a tech of business B only, when the owner of A assigns or reassigns to them, then the answer is a bad tech and no one is told

## Out of scope

- A tech who turned "Job changed or canceled" off is not told (their F17 setting wins). Edan
  said "always notified": if that should override the setting, it needs a product call (needs Edan)
- Own words for "you got a job" (a new category such as `job_assigned`, its setting and app
  text): today the new tech's notification shows as "Job changed or canceled"
- Telling the customer, a reason for the take-back (no source asks)
- Take back of a `new` or `offered` job through this route: assign and pull back cover them
- Move to Unassigned from the web calendar (no design), mobile take back screens (none built)
- The web New job drawer notes (B156, PR #362)
