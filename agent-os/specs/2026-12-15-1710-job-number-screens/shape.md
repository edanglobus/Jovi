# Shape: Job number on screens (B186)

## Scope

Backlog B186. B155 and B185 put `number` on every job answer (`jobListItemSchema`,
`boardJobSchema`, `jobSchema`); B121 put it on board rows. This item shows it as `#1042` where an
approved design shows a job number. No API, contract or database change.

## Design check (done in spec phase)

| Screen                      | Design                                                         | Shows                    | Code                                                    |
| --------------------------- | -------------------------------------------------------------- | ------------------------ | ------------------------------------------------------- |
| Web jobs table              | `web/jobs-and-customers/...-jobs-table-details-open.png`       | "Job" column #1043       | `web/features/jobs/components/JobsTable.tsx`            |
| Web job drawer              | same                                                           | "Type · #1043"           | `web/features/jobs/components/JobDrawer.tsx`            |
| Web dashboard               | `web/dashboard/dashboard-dashboard-default.png`                | "Type · #1043" rows      | `web/features/dashboard/components/*`                   |
| Web customer drawer         | `web/new-customers-.../customers-customer-detail-drawer.png`   | "J-1851 · Type"          | `web/features/customers/components/CustomerDrawer.tsx`  |
| Phone month detail          | `mobile/owner-companion-history-and-export/...-month-detail`   | "Type · #1042"           | `mobile/features/history/history.ts` (`historyRow`)     |
| Phone customer card         | `mobile/new-owner-phone-.../customers-customer-detail-default` | "J-1851 · Dec 17 · Dani" | `mobile/features/customers/customers.ts` (`cardJobRow`) |
| Phone Today board, tech job | `today-and-dispatch-today-default`, `job-flow-...-on-the-way`  | no number                | out of scope                                            |
| Phone jobs list / search    | `search-and-filters-jobs-filtered`                             | "Type · #1042"           | already done (`search.rowTitle`)                        |

`J-1849` in designs becomes `#1849` (issue #150).

## How

- Text through `t()` with `#{number}`, the pattern `search.rowTitle` and `money.question.line`
  already use. New keys in `apps/web/src/i18n/en.ts` and `apps/mobile/src/i18n/en.ts` next to each
  feature's keys (e.g. `jobs.column.job`, `jobs.rowTitle`, `customers.jobTitle`,
  `history.rowTitle`, `customers.jobLine`)
- Logic stays in the pure row builders (`historyRow`, `cardJobRow`, web `jobs.ts` /
  `dashboard.ts` / `customers.ts`), so tests are plain unit tests; components only render
- Web tests build numbers with a helper, never a `#1842` literal (learning #280: the raw hex check
  scans test files)

## Decisions (autopilot, small and reversible)

- Format `#1042` everywhere, also where a design shows `J-1849` (issue #150)
- Web customer drawer keeps the design order: number first (`#1851 · Water heater repair`); the
  phone customer card puts it first in the subtitle, as its design does
- No new shared helper: two text keys per app, same as existing job number text

## Out of scope

See `acceptance.md`.
