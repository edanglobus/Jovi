# Shape: feat(jobs): jobs list filters by cancel reason [b497]

"What got away" (B460) counts the canceled jobs of a month without "Made by mistake". The jobs list
can't ask for the same jobs, so the card has no "See the jobs" link. This adds the filters (B497;
product spec F9 "tap any number to open the filtered job list" and F10).

## Contract

Three new optional fields in `jobFiltersSchema`. No new route, no new error code.

| Field          | Shape                             | Matches                                    |
| -------------- | --------------------------------- | ------------------------------------------ |
| `cancelKinds`  | 1 or more of `cancelKinds`        | canceled jobs with one of these reasons    |
| `canceledFrom` | UTC time                          | canceled jobs closed at or after it        |
| `canceledTo`   | UTC time, after `canceledFrom`    | canceled jobs closed before it             |

- Taken by `POST /v1/jobs/search`, `POST /v1/jobs-table/search`, `POST /v1/exports/jobs` and
  `POST /v1/exports/jobs/queue`. Access and answers stay as they are
- 400 `validation_failed`: a wrong or empty `cancelKinds`, or `canceledFrom` not before `canceledTo`
- The card's jobs: the five kinds without `made_by_mistake`, and the month as `canceledFrom` and
  `canceledTo` (`monthBounds`)

## Choices

- A range of its own: `doneFrom` and `doneTo` match done jobs only, and `from` and `to` are the start
  time, while the card counts by the time of the cancel
- The caller names the reasons it wants; no "all but" filter
- The kind comes from `jobs.cancel_kind`, as in the card, so the two can't disagree. Typed words and an
  erased reason are `other`. The reason text is never in an answer or a log
- `cancelKinds` moves from `contract/analytics.ts` to `contract/jobs.ts`: analytics imports jobs, not
  the other way

## Database

One migration, `20261223232000`, functions only. `jobs.matching_jobs`, `jobs.search_jobs` and
`jobs.jobs_table` get three new last arguments, `default null` on the two the API calls, so the API
version before this one still works. New arguments mean drop and create: start from the newest body
(`matching_jobs` is in `20261223213200_tech_adds_reads.sql`), drop the old signature, and set the
grants again.
