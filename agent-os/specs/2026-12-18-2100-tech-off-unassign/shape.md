# Shape: Turning a tech off unassigns open jobs (B256)

## Scope

When the owner turns a tech off, the tech's open jobs that are not yet started go back to
Unassigned; started jobs stay with the tech. Source: Edan's decision 2026-12-18 (backlog B256),
as the approved B245 design confirm says ("2 open jobs go back to Unassigned", Team / Turn off
tech / Confirm `211:10024`). Before this, turning off kept every job (B29, B245 out of scope).

## Not yet started, defined

From the job statuses in `packages/shared/src/contract/jobs.ts`
(`new, offered, accepted, on_the_way, arrived, done, canceled`):

- **Not yet started**: `accepted`. A scheduled job is an accepted job with a time; there is no
  other status before On the way. These go back to Unassigned (`new`, no tech, `accepted_at`
  cleared), the same move the owner's take back makes (B234)
- **Started**: `on_the_way` and `arrived`. They stay with the tech; the owner can still take
  them back by hand (B234)
- `new` and `offered` jobs have no tech; `done` and `canceled` are closed. Not touched

## Database (one migration, no API route or contract change)

- New door `dispatch.unassign_not_started(business, tech) returns integer` (granted to no one):
  each `accepted` job of the tech in that business, in id order, goes back through
  `jobs.take_back(job, tech, ['accepted'])` (row lock, the status trigger writes the
  `accepted > new` event with the caller as its user, the board signal row is bumped). The
  tech's accepted offer on those jobs becomes `taken`, like a take back. Answers how many moved
- `identity.disable_member` calls it after the membership turns off (only on `disabled`; refused
  answers change no job). A retry calls it again and finds nothing left to move
- The tech is not told (they are off): no notification, no outbox row. The owner board updates
  through the existing `jobs.board_changes` signal
- Lock order: the person's memberships (as today), then each job row. A tech who presses On the
  way at the same moment either wins (the job is started and stays) or waits and then finds the
  job gone

## Web (copy and the confirm component only)

`TurnOffDialog` splits the listed jobs by status: "<n> open jobs go back to Unassigned" (accepted)
and "<n> started jobs stay with <name>" (on the way, arrived). While the jobs load or fail, the
old heading "<name> still holds <n> open jobs" stays. The job search itself does not change.

## Touches

- Folders: `supabase/migrations`, `supabase/tests`, `apps/web/src/features/team/components`
  (`TurnOffDialog.tsx`, its dom test), `apps/web/src/i18n` (team.member keys),
  `apps/web/AGENTS.md`, `supabase/AGENTS.md`
- Tables written: `jobs.jobs`, `dispatch.job_offers` (through the door). Contract: none
