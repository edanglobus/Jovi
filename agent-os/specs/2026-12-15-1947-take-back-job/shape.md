# Shape: Owner takes back or reassigns a taken job (B109)

## Scope

Today a taken job can only be canceled by the office (B108) or given back by its tech (B115).
This item lets someone with `job.assign` take an `accepted` or `on_the_way` job from its tech:
to Unassigned (`new`, no tech), or straight to another person, as a direct assign (product spec
F1 assign "direct assign without accept", F11 "Unassigned" column and overlap warning, F17 tech
"change or cancel on my job", 8.6 "Create and assign jobs": owner yes, tech no;
v0-acceptance F2 "Direct assign gives the job to the tech with no accept step", F3 legal order
and every change recorded, F11 Unassigned and overlap warning). It reuses B115's
`jobs.take_back` door (the only legal move back to `new`) and B23's assign rules.

## Route (new, `packages/shared/src/contract/dispatch.ts`, `takeBackJob`)

| Method | Path                         | Access       | Errors                                                                                  |
| ------ | ---------------------------- | ------------ | --------------------------------------------------------------------------------------- |
| POST   | `/v1/jobs/{jobId}/take-back` | `job.assign` | 400 `validation_failed`, 403, 404 `not_found`, 409 `illegal_status_change`, `tech_busy` |

- **Body**: `businessId`; `techId` optional (left out: the job goes to Unassigned; your own id
  is "I'll take it"); `allowOverlap` (default false, as on `assignJob`)
- **Answer** 200 `{ job, techNotified }`: `techNotified` true when the old tech got `job_changed`
- **400**: the new tech is not an active member who can accept (path `techId`), as `assignJob`
- **409 `illegal_status_change`**: the job is offered, arrived, done or canceled, or `new` while
  a `techId` is sent (use `assignJob`). **409 `tech_busy`**: as `assignJob` (`busyJobIds`)
- **Retry safe without a key**: a job already where it was asked (held by `techId`, or `new` with
  no tech when `techId` is left out) answers 200 unchanged, `techNotified: false`. Held by
  `techId` counts only while `accepted` or `on_the_way`; later it is 409
- Not in `dispatchRoutes` yet: `test-writer` adds it and runs `pnpm contract`

## Database (one new migration)

`dispatch.take_back_job(business, job, tech uuid default null, allow_overlap boolean default
false)`, security definer, only `jovi_api` runs it. Order of checks, lock order as `assign_job`
(job row via `jobs.dispatch_view` -> tech lock -> offers):

1. `platform.can(business, 'job.assign')` else 42501
2. `jobs.dispatch_view` null -> `not_found`
3. no `tech` and the job is already `new` with no tech -> `unchanged {job, tech_notified: false}`
4. status not `accepted` / `on_the_way` -> `illegal` (before the same-tech check, so an arrived,
   done or canceled job asked for its own tech is illegal, not unchanged)
   - a `tech` that already holds the job -> `unchanged`, no write
5. a `tech`: not in `identity.accepter_ids` -> `bad_tech`; `dispatch.lock_tech_time`; overlap
   (`jobs.tech_busy_job_ids`) unless `allow_overlap` -> `tech_busy {busy_job_ids}`. All before
   any write, so a refusal changes nothing
6. `jobs.take_back(job, old tech, ['accepted','on_the_way'])`, null -> `illegal` (event: old
   status -> `new`, by the caller); the old tech's `accepted` offer answers `taken` (accepting again answers `taken`;
   a later send to everyone offers it to them again, unlike a hand-back)
7. a `tech`: `jobs.give_to(job, tech, ['new'])` (event `new` -> `accepted`)
8. old tech is not the caller: `messaging.notify_job_changed(business, job, old tech)` (setting,
   quiet hours, outbox in the same transaction, as B85 and B108)
9. answers `taken_back {job, tech_notified}`

No money columns, no ledger move, no `dispatch.hand_backs` row (that table is the tech's reason).

## API (`apps/api/src/modules/dispatch`)

- `takeBackJob` use case: repo outcome -> `Result`; when `techNotified`, `outbox.deliverDue`
  (like `cancelJob`, `handBackJob`). Route in `dispatch.routes.ts` beside `assignJob`

## Touches

- Folders: `apps/api/src/modules/dispatch`, `packages/shared/src/contract` (`takeBackJob` only),
  `supabase/migrations`, `supabase/tests`
- Tables: `jobs.jobs`, `dispatch.job_offers`, `messaging.notifications`, `platform.outbox`
  (rows only, no table change)
