# Shape: Web New job Length chips (B272)

B143 (#451) gave a job its own length: `jobs.duration_minutes`, copied from the job type at
create, and `createJob` takes an optional `durationMinutes` (5 to 1440 whole minutes,
`jobLengthMinutesSchema` in `@jovi/shared`; left out = the job type's length). The phone New job
has the Length chips (design N.1). The web New job drawer (B156) left them out, waiting for B143.
The approved web drawer (`design/web/new-team-actions-job-money-insights-and-log-in-web/jobs-new-job-drawer.png`,
Figma `212:10536`, 2026-12-18) shows them in the Job card, under Job type and Price:
"Length 1 h | 1 h 30 min | 2 h | Other", with 1 h 30 min picked for Water heater repair.

## What it is

- **Length** row in the Job card, shown once a job type is picked (the length starts from it).
  Chips: 1 h, 1 h 30 min, 2 h, Other (60, 90, 120 minutes; a named constant). The chip equal to
  the shown length is picked; a length on no chip shows on Other as "Other · 45 min"
- Draft gains `durationMinutes: number | null`; null = the job type's length. A draft saved in
  the tab before this change (no field) reads as null, never as a broken draft
- Picking another job type sets it back to null (B143 rule, design "starts from the job type")
- Other opens a minutes box (whole minutes). Out of range or not a whole number: "Enter 5 to
  1440 minutes." under it and nothing is sent. A 400 `validation_failed` with path
  `durationMinutes` shows its message there too (the drawer's field error rule)
- Create job sends `durationMinutes` = the shown length, always (what the owner saw is booked)
- No helper text: the web design shows none (the phone's is from N.1)

## API

No route, contract or database change. `createJob` body `durationMinutes` (B143) as it is.

## Code

`apps/web/src/features/new-job/`: `form.ts` (draft field, `asDraft`, `withJobType`,
`draftLength`, `lengthChips`, problem `lengthInvalid`, `toCreateBody`), `hooks/use-new-job.ts`
(job type change goes through `withJobType`), `components/LengthChips.tsx` (small, from the Job
card), `src/i18n/en.ts` (`newJob.length.*`, `newJob.problem.lengthInvalid`).

**Reuse**: the phone's `withJobType`, `draftLength` and `lengthChips` are a few lines tied to
each app's draft and `t()`, and the chip lists differ (phone adds 3 h). Web is the second use:
copy (`global/reuse.md`, rule of three); never import `apps/mobile`. The range check reuses
`jobLengthMinutesSchema` from `@jovi/shared`. Moving the shared form rules down stays the
follow-up named in B156.
