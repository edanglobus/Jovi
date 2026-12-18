# Shape: Take back or reassign a job at any open status (B234)

## Scope

Edan's answer on #333 (2026-12-18): "the owner can do what he wants with the job: he may take
back a job at any status, Arrived included. The tech on the job is always notified, and on
reassign the new tech is notified too." B109 refused an `arrived` job and told only the old tech;
B147 (web calendar) said so in its notes. This item:

- **Take back** (`POST /v1/jobs/{jobId}/take-back`, B109) also works on an `arrived` job: to
  Unassigned or straight to another person. The open statuses where a tech is on the job are
  `accepted`, `on_the_way`, `arrived`. A job with no tech on it (`new`, `offered`) is handled by
  assign (B13) and pull back (B233); take back still answers 409 for `offered` and for `new` with
  a `techId`. `done` and `canceled` stay 409
- **Tell the new tech**: on a reassign (take back with a `techId`) and on a direct assign
  (`POST /v1/jobs/{jobId}/assign`), the person who gets the job is told, unless they are the
  caller ("I'll take it"). The old tech is still told as in B109
- **Web notes** (`apps/web/src/features/calendar`): the drawer notes say what the API now does,
  in the approved design's words, and an `arrived` job block opens the Move drawer

## Which category tells the new tech

`job_changed`, the tech category for "change or cancel on my job" (product spec F17). A job given
to a tech is a change on their jobs; no new category, no new setting, no new app words. The same
door as B85, B108 and B109 (`messaging.notify_job_changed`): it honors the tech's own setting
(F17 "inside the app the user picks categories") and quiet hours (center row, push only if
urgent), and writes the push to the outbox in the same transaction.

"Always told" is read as: told in every status and on every path (take back, reassign, direct
assign), as far as the tech's own F17 setting allows. A setting that is off still wins
(Out of scope, question for Edan).

## Routes (contract change: additive answer fields only)

| Route                                    | Change                                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------ |
| `POST /v1/jobs/{jobId}/take-back` (B109) | `arrived` allowed. Answer adds `newTechNotified` (the tech who got the job was told) |
| `POST /v1/jobs/{jobId}/assign` (B13)     | Answer adds `techNotified` (the tech who got the job was told)                       |
| `POST /v1/jobs/{jobId}/pull-back` (B233) | No change: an `arrived` job still answers 409 (Undo is seconds after a send)         |

409 `illegal_status_change` on take back now means: offered, done or canceled, or `new` while a
`techId` is sent. An `arrived` job asked for the tech who holds it answers 200 unchanged (retry
safe, as for `accepted`). Errors are otherwise unchanged.

## Database (one new migration)

- `jobs.check_status_move`: replaced; `arrived -> new` is legal inside `jobs.take_back` only (the
  same `jobs.taking_back` flag), like `accepted`, `on_the_way` and `offered`. Hand back (B115)
  keeps its own from statuses, so a tech still can't give back an arrived job
- `dispatch.take_back_job`: replaced, same signature. From `accepted`, `on_the_way`, `arrived`.
  After `jobs.give_to`, the new tech gets `job_changed` unless they are the caller. Answers add
  `new_tech_notified` (false on Unassigned and unchanged)
- `dispatch.assign_job`: replaced, same signature. After `jobs.give_to`, the tech gets
  `job_changed` unless they are the caller. `assigned` answers add `tech_notified`
- `dispatch.pull_back_job`: unchanged (it checks the status itself before it calls take back)

No new table, column or grant. No money moves.

## API (`apps/api/src/modules/dispatch`)

- Take back repo and use case pass `newTechNotified`; the outbox delivers when either tech was told
- Assign repo and use case pass `techNotified`; `assignJob` gets the outbox (like `sendOffers`)
  and delivers when the tech was told

## Web (`apps/web/src/features/calendar`, `apps/web/src/i18n` calendar keys only)

- `drawerKind`: `arrived` opens the Move drawer
- Assign drawer note: "Dani gets a push right away." (`offered`: "Assigning ends the open offer.
  Dani gets a push right away."), as the approved design `188:9350`
- Move drawer note: "Dani and Mike both get a push. The customer is not messaged." once a tech
  is picked, as the approved design `188:9768`; before a pick: "Dani gets a push. The customer is
  not messaged." (B147)
- Not the New job drawer (`apps/web/src/features/new-job`, PR #362)

## Touches

- Folders: `apps/api/src/modules/dispatch`, `packages/shared/src/contract` (`takeBackJob`,
  `assignJob` answers), `supabase/migrations`, `supabase/tests`, `apps/web/src/features/calendar`,
  `apps/web/src/i18n` (calendar keys)
- Tables: `jobs.jobs`, `dispatch.job_offers`, `messaging.notifications`, `platform.outbox` (rows
  only, no table change)
