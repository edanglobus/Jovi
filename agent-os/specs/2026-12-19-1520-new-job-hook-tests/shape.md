# Shape: New job hook tests (B293)

Source: backlog row B293, the spec-verifier findings on PR #498 (B80). Parent spec:
`agent-os/specs/2026-12-19-1430-new-job-business-picker` (approved). Test gaps only, no new
behavior.

## Gaps

1. **Techs follow the business**: the B80 switching line "job types and techs are B's" tested only
   the job types query key. The free techs read (`hooks/use-new-job.ts`) is keyed by business too,
   but inline in the hook, so no test sees it
2. **Names are read again**: the test checked `rowTap` answers `"read_again"`; nothing proves the
   hook then calls `refetch()` (`hooks/use-business-choice.ts`)
3. **Hook wiring**: untested that the choice waits for the saved last used business before it
   picks, that a sheet pick beats last used, and that failed storage reads or writes fall back

## Plan

Mobile vitest runs plain TS only (no React). So the hook's decisions move into plain functions
the hooks call, and the tests use those:

- `free-techs-read.ts`: `freeTechsKey(businessId, jobId)`, used by `useNewJob`
- `business-choice.ts`: `loadLastUsed(store, warn)`, `choiceBusinessId(...)` (null while last
  used is read; sheet pick beats last used), `tapBusinessRow(...)` (runs `refetch` or opens the
  sheet), `pickAndSave(store, id, warn)` (a failed save still picks)
- `useBusinessChoice` becomes a thin wrapper. Behavior does not change

## Out of scope

- Rendering tests for hooks or screens (no React test runner in mobile)
- Any change to what the Business row, sheet or Pick techs do
