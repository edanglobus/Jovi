# Shape: Owner sees who is unavailable (B149)

## Scope

B75 lets a tech turn new offers off per business (`dispatch.availability`). Edan, issue #172
point 6: "yes, on the board and in the send picker, only for their own business". The approved
Availability design (`design/mobile/new-technician-life-and-notifications`, "Account /
Availability / Week") says "the office sees it on the board". This item shows that mark on the
owner's phone:

1. **Send picker** (New job, Pick techs step, B79): an unavailable tech's row reads
   "Unavailable" in the row's detail line and can't be ticked (`sendOffers` refuses them, 400)
2. **Board** (Today, B20): an In progress row of an unavailable tech reads
   "Dani · on the way · Unavailable"

No new drawing: both marks are text in the detail line the approved designs already have
(`owner-companion-today-and-dispatch` Today, `states-new-job` Pick technicians), through `t()`.

## Routes

| Method | Path                    | Id                     | Access         | Errors                                                            |
| ------ | ----------------------- | ---------------------- | -------------- | ----------------------------------------------------------------- |
| GET    | `/v1/unavailable-techs` | `listUnavailableTechs` | `job.view_all` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` |

- Query `businessId`. Answer 200 `{ techIds: uuid[] }`: active members who can take jobs
  (`identity.accepter_ids`) with an availability row `available = false` in this business,
  sorted. Ids only: names already come with the board and the free techs list
- 404 `not_found`: the caller is not in the business. 403: no `job.view_all`, checked twice
  (`assertCan` in the route, `platform.can` live in the database, 42501)
- Contract written in `packages/shared/src/contract/dispatch.ts` and exported, **not** in
  `dispatchRoutes` yet (drift test); `test-writer` adds it and runs `pnpm contract`
- Read through `dispatch.unavailable_techs(business uuid) returns jsonb`, security definer,
  granted to `jovi_api` only (new migration, functions only)
- **Board row** (build step 5, after PR #240 merges, see Touches): `BoardJob` gains
  `techId: uuid | null` (additive answer field, `/v1` stays). `jobs.board` row adds `tech_id`;
  `board.repo.ts` maps it

## Decisions (autopilot, small and reversible)

- **Own business only**: the list is per business, so a tech unavailable in business B shows
  available on A's board and picker. Techs never see the list (`job.view_all` is owner only)
- **One list, two screens**: a dispatch read of dispatch's own table, rather than a field added
  to two jobs reads. `jobs` keeps no knowledge of availability
- **Access `job.view_all`** (the board's key): seeing the team's state is an office view. A
  caller who can assign but not view all (no such default role) gets 403 and the picker simply
  shows no marks
- **Picker**: unavailable rows go after the others (API order kept inside each group), detail
  "Unavailable", not tickable. A tech both unavailable and on a job reads "Unavailable" (it is
  the reason they can't be picked). If the list fails or is offline, the picker shows rows with
  no marks (the send refusal still protects); no new error state
- **Board**: the list is asked with the board (same 4 s refresh, same stop rules, `gcTime: 0`).
  The mark shows on In progress rows only (the only rows that name a tech). A failed list read
  shows the board without marks
- **Everyone**: unchanged; `sendOffers` already skips unavailable techs (B75)

## Out of scope

- A team strip or a separate "who is unavailable" list on Today (no approved design)
- The mark on Later today rows (they show a time, not a tech), the web dashboard (lane web),
  the owner's "Choose a tech" sheet (not built yet)
- Working hours, on call and time off from the Availability design (F11, V1), the tech's
  availability switch screen
- Live push of availability changes (the board's 4 s ask covers it)

## Touches

`apps/api/src/modules/dispatch`, `packages/shared/src/contract/dispatch.ts`,
`supabase/migrations` (new), `supabase/tests/unavailable_techs.sql` (new),
`apps/mobile/src/features/new-job`, `apps/mobile/src/features/board`, `apps/mobile/src/i18n`;
after #240 merges: `packages/shared/src/contract/jobs.ts` (`boardJobSchema`),
`apps/api/src/modules/jobs/adapters/db/board.repo.ts`. Tables: `dispatch.availability` (read
only). Functions: `dispatch.unavailable_techs` (new), `jobs.board` row (replaced, step 5)
