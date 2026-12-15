# Shape: Avg. ticket on the web monthly archive (B210)

## Scope

The **Avg. ticket** column of the owner web's Monthly archive (`design/web/reports-and-payroll`
Monthly archive, Figma `72:3368`, approved 2026-12-13), left out of B189 because
`listHistoryMonths` (B71) had no average. Product spec F9 "average per job" (a top number of a
month) and F12 "Monthly archive"; v0-acceptance "F9, F12" (the API decides every number, revenue
by close date in the business time zone). Read only, no table change.

**Average rule (reused, not new)**: the same `averageCents` as `getMonthInsights` (B26) and the
This month and Compare tiles (B106, B191): revenue / jobs done of the month, cents, half up; null
with no job done. It is read from `analytics.numbers_of`, which already answers `average_cents`,
so the archive and This month can never disagree. Scope as the rest of the row: `business` for a
caller with `analytics.view_all`, else `own` (the caller's revenue / the caller's jobs).

## Contract change (staged by `test-writer` with the red tests, not committed in this phase)

Adding a required field makes the live route's response check and the existing fixtures fail
until the API answers it, so the contract lands with the red tests. Exact change in
`packages/shared/src/contract/analytics.ts`, `historyMonthSchema`, after `jobsDone`:

```ts
  /** revenueCents / jobsDone, rounded half up; null with no job done (as getMonthInsights). */
  averageCents: z.int().nullable(),
```

No new route, no new error. `apps/api/openapi.yaml` is regenerated with `pnpm contract`.

| Method | Path                 | Access      | Errors (unchanged)                       |
| ------ | -------------------- | ----------- | ---------------------------------------- |
| GET    | `/v1/history/months` | `signed_in` | 400 `validation_failed`, 404 `not_found` |

## API and DB

- **New migration** `supabase/migrations/20261215163000_archive_average.sql`:
  `create or replace function analytics.history_months(business uuid)`, same body as
  `20261215090000_monthly_archive.sql` plus `'average_cents', n.numbers -> 'average_cents'` in
  each month; the same revoke and `grant execute ... to jovi_api`. The merged migration is not
  edited. No new `jovi_api` function, so `business_isolation.sql` does not change
- **pgTAP** `supabase/tests/history_months.sql`: new checks for `average_cents` (plan grows)
- **Adapter** `apps/api/src/modules/analytics/adapters/db/archive.repo.ts`: `monthRow` reads
  `average_cents` (int, nullable) into `averageCents`. Use case and route unchanged (`yearsOf`
  adds no average: years have no Avg. ticket in the design)

## Web (`apps/web/src/features/insights`)

- `archive.ts`: `ArchiveRow.average` = `showNumber("money", one.averageCents)` (whole dollars as
  the This month tile, "—" for null)
- `pages/archive-page.tsx`: column **Avg. ticket** (`t("insights.avgTicket")`, the existing word)
  between Settlement and vs prev., as the design; one line, cut with "…" as the other values
- vs prev. stays the revenue change (B189); no average change is shown (the design has none)

## Phone

No phone change: the phone History design has no average. Only the test fixtures in
`apps/mobile/src/features/history/archive.test.ts` gain `averageCents` so they type check.

## Out of scope

- Average on the year lines (`years`) or the year chips: not in the design
- An "Avg. ticket" on the phone History rows: not in the phone design
- Export to Excel on History, entry point to History (needs-edan #262): as B189
