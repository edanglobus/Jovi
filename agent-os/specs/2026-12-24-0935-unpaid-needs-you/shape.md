# Shape: unpaid invoices under Needs you on Today (B590, API and web)

Came from `../2026-12-24-0141-unpaid-in-job-lists` (B564, B373), which left Today out. Sources: V0 F16;
`design/v4/ux-review/web-today.png` (the Needs you rows); `design/v4/insights/web-insights.png` (ages of
unpaid money). **The phone half of B590 stays open**: the phone shows nothing new until it is built.

## Scope

- **API**: `GET /v1/board` says how many invoices have waited over a week, and their total
- **Web**: one more row, the last one, under Needs you on `/`

## The row

No picture has it, so it follows "2 jobs not closed" with Review:

| Part   | Words                                                               |
| ------ | ------------------------------------------------------------------- |
| Title  | "2 unpaid invoices", "1 unpaid invoice"                             |
| Line   | "$815.00 · sent over a week ago"                                    |
| Button | Review, named "Review: 2 unpaid invoices"; opens `UNPAID_JOBS_HREF` |

Gray line, not amber: nothing is late today. Always last, under the API's own rows.

## When it shows

An invoice counts when all three hold:

1. It is unpaid: the glossary's word, `documents.unpaid_invoices`' rule, asked and not written again
2. Its job is done and not deleted, as in Needs you of the Jobs table. An invoice sent ahead of the visit
   waits for the visit, and a canceled job has no way out but a false "paid" (B591)
3. It was sent more than 7 days ago: from the day the current version was sent to today, both in the
   business time zone. Day 7 does not count, day 8 does. It is the age that ends Insights' first group,
   "Up to 7 days" (`UNPAID_NEW_DAYS`)

A new version sent starts the days again, as on Insights. An email sent again does not.

## Contract (`getBoard` in `packages/shared/src/contract/jobs.ts`)

Not in this commit: the field is required in the answer, so types break until the API serves it.
`test-writer` adds it with the red tests and runs `pnpm contract`.

```ts
// in the answer, after needsYouCount
/** Invoices that wait to be paid. Beside `needsYou`: an app fails on a reason it doesn't know. */
unpaid: z
  .object({
    invoices: z.int().min(1),
    totalCents: z.int().min(0).describe("What the customers owe, tax too"),
  })
  .nullable()
  .describe(
    "Done jobs' invoices sent more than 7 days ago and not marked paid. Null when none, or without job.close. Not in needsYou or needsYouCount",
  ),
```

| id         | method, path    | access         | input        | errors                                                                      |
| ---------- | --------------- | -------------- | ------------ | --------------------------------------------------------------------------- |
| `getBoard` | GET `/v1/board` | `job.view_all` | `businessId` | as today: 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` |

**Older phones are safe.** `needsYou` is a strict union, so a new `reason` would fail the whole board.
A new field is dropped by the installed app's parse (`z.object`, `readAnswer`). `needsYouCount` must not
count it: the phone would say "1 more" about a row it can't show. `todayReasons` does not change.

## Permissions

`job.close` in the business, checked live with `platform.can`, on top of the board's `job.view_all`: the
right the job lists use for an unpaid invoice. Without it `unpaid` is null and the rest of the board is as
before. Sums only: no customer, job or invoice number.

## Database

One migration, functions only: no table, column, index or RLS change. Version `20261224183000`; at build check
that it is later than `origin/pre-develop` (last is `20261224160000`) and every open PR (#902 plans
`20261224172000`).

- `documents.unpaid_sent(business)` also answers `job_id`. A new column means drop and create, with its
  revoke. `analytics.money_to_act_on` picks its columns by name and does not change
- `jobs.unpaid_waiting(business uuid, at timestamptz) returns jsonb`: `{invoices, total_cents}` or null, by the rules
  above, `job.close` too. `stable`, granted to no one; takes the moment so day edges test without a clock.
  Its 7 is `UNPAID_NEW_DAYS`: say so in a comment, as `today_at` does for its order. A route test builds its
  dates from the constant, so the two can't drift
- `jobs.board` (last in `20261222230000`) adds `'unpaid'`. `create or replace`, same signature.
  `jobs.today_at` stays as it is
- The API version before this one drops the new key (`boardAnswer` is a plain `z.object`)

**Cost**: the board is asked every 4 s. The unpaid rows come through `invoices_one_unpaid` (a handful), then one
key read per job.

## Web

- `needText` stays for the API's rows. `today.ts` gets the words of this row, `NeedsYou` draws it after the others
- `isEmptyDashboard` is false while `unpaid` is there
- "3 more" still counts only the API's rows, under the list
- Today shows the same business as Jobs (`viewAllBusiness`), so Review needs no other check
- Marking paid sends no live signal. Coming back to Today reads the board again at once (`gcTime` 0); a Today
  left open on another screen follows within the 60 s check. No new trigger for a row that waits a week

## Decisions (autopilot, small and reversible)

- One row with a count and a total, not a row per invoice: Needs you stays short, and Mark paid is one press
  away in the list
- After a week, not on the day of sending: the Jobs table marks an unpaid job at once, Today is only for
  what the owner must act on now
- Review opens all unpaid jobs, so the list can show more than the row counts (newer ones, open and canceled
  jobs). The row says "sent over a week ago", so both are true. No new filter for this
- "Nothing needs you right now" and its line keep their words
- An unpaid invoice of $0.00 counts, as in the job lists

## Proposed backlog row (the run adds it)

- Phone: the unpaid row under Needs you on Today, from `unpaid` of `/v1/board`; it opens the Unpaid jobs of B589

## Touches

`packages/shared/src/contract` (`jobs.ts`), `apps/api/openapi.yaml`, `apps/api/src/modules/jobs` (board read only),
`apps/web/src/features/dashboard`, `apps/web/src/i18n/en.ts`, `apps/web/test` (builders),
`apps/mobile/src/features/board` and `features/today` (test builders only: `unpaid: null`),
`supabase/migrations` (one new file), `supabase/tests`, `supabase/AGENTS.md`, `apps/web/AGENTS.md`,
`agent-os/product/architecture.md`, `agent-os/product/glossary.md`. Tables: none.

Open PRs on 2026-12-24: #899 plans changes in `modules/jobs` too (a tech's saved moves, not the board); its code
is not pushed yet, so look again at build. #900 and #902 change other functions; #901 other phone folders.
#895 shares only `en.ts`: own lines.
