# Shape: Job number on every job answer (B185)

## Scope

Backlog B185, the follow-up B155 left out of scope (`specs/2026-12-15-0552-job-number`,
`shape.md` "Out of scope"). B155 put the job number on create, edit, board and search answers
through `numberedJobSchema`. This item moves `number` onto `jobSchema` itself, so every route that
answers a job carries it: the work view, dispatch offers (send, assign, accept), status, cancel,
close and correct. No screen (B186 shows `#1042`).

## Contract (`packages/shared/src/contract/jobs.ts`)

No new route and no route list change, so no drift issue. Answers change:

- `jobSchema` gains `number: jobNumberSchema` (required). `JOB_NUMBER_START` and
  `jobNumberSchema` move above `jobSchema` so it can use them
- `numberedJobSchema` and `NumberedJob` go away: `createJob` and `editJob` answer `jobSchema`,
  code uses `Job`. Their exports leave `packages/shared/src/index.ts` (no other user: checked
  open PRs and `apps/*`)
- Routes that now carry `job.number`: `getJobWork`, `sendOffers`, `assignJob`, `acceptOffer`
  (`dispatch.ts` imports `jobSchema`, no edit there), `moveJobStatus`, `cancelJob`, `closeJob`,
  `correctJobAmount`. `pnpm contract` regenerates `apps/api/openapi.yaml`

## API (`apps/api/src/modules/jobs`)

- `jobRow` (`adapters/db/jobs.repo.ts`) reads `number` from `jobs.job_answer` (B155 already adds
  the key) and maps it; `numberedJobRow` goes away and its users (create, edit) use `jobRow`.
  Dispatch reads jobs through `jobRow` (`index.ts`), so its answers gain the number with no code
  change in `modules/dispatch`
- **Stored answers** (close and correct, idempotency keys live 24 hours): an answer saved before
  this change has no `number`. On replay the repo reads the job's number in the same
  transaction (`jobs.stored_job_number`) and adds it (the number never changes, so the answer is the same as a fresh one).
  Without it a retry in that window fails with a 500
- App test builders (unit tests in `application/`) gain `number: 1001`

## Database

One small migration (`20261215172000_stored_job_number.sql`): `jobs.stored_job_number(business,
key)`, definer, granted only to `jovi_api`. A tech can no longer read a closed job (RLS), so the
close replay reads the number through the key the caller already holds (own key, own business).
No answer function changes. Every answer SQL function (`jobs.move_status`, `cancel_job`, `close_job`,
`correct_amount`, `work_view`, `dispatch.send_offers`, `assign_job`, `accept_offer`,
`jobs.create_job`, `edit_job`) builds its job through `jobs.job_answer`, which has carried
`number` since `20261215062200_job_number_answers.sql`. A pgTAP file checks that each one answers
the key, so a later replace cannot drop it.

## App fixtures (test data only)

A trial typecheck with `number` on `jobSchema` fails only in test builders: API
`application/{cancel-job,get-work,move-status}.test.ts`, mobile
`features/tech-job/{offer,offline-moves,work}.test.ts` and
`features/my-schedule/saved-reads.test.ts`. Each gains `number: 1001`. No app code changes.

## Dispatch tests stay out of `modules/dispatch`

Open PR #293 works in `modules/dispatch`. Dispatch answers are covered by the pgTAP answer checks
(SQL side) and a `jobRow` test (API side, jobs module); the dispatch route tests are untouched.

## Decisions (autopilot, small and reversible)

- Remove `numberedJobSchema`, not keep it as an alias: one name for one shape
- Old stored answers get the number on replay, not by rewriting saved keys in a migration
- Found in build: the replay needs a definer function (closed jobs are hidden from the tech), so
  the "no migration" plan gained one read-only function

## Out of scope

- Screens showing `#1042`: B186
- Calendar and My schedule blocks, Excel export, ledger lines: rows when a design shows them
- `getOffer` (the offer view has its own schema, not `jobSchema`)
