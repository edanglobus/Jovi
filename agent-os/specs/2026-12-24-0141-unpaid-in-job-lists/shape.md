# Shape: unpaid invoices in the job lists (B564) and the Jobs table (B373)

## Scope

- **API (B564)**: both job lists (`searchJobs`, which is also the history, and `searchJobsTable`) say
  which jobs have an unpaid invoice, filter by it and add it up
- **Web (B373)**: in `/jobs`, unpaid done jobs join "Needs you", an Unpaid view, the unpaid total and a
  Mark paid button

Sources: V0 F16; `../2026-12-22-0100-ui-shift-v4/shape.md` ("Jobs table"); `design/v4/jobs-table.png`
(327:2679), `jobs-table-small-screen.png` (327:3868); `../2026-12-22-1800-jobs-table-api/` (B371),
`../2026-12-22-2006-web-jobs-v4/` (B345), `../2026-12-23-1930-web-invoice-screens/` (B336).

## What "unpaid" means (one definition)

**A job is unpaid when a live version of its invoice has the status `sent`.** What it owes is that
version's `total_cents`. It is what the invoice page and card already call Unpaid.

| Case                                          | Unpaid                                             |
| --------------------------------------------- | -------------------------------------------------- |
| No invoice, only a draft, paid, or `replaced` | No                                                 |
| Sent, and a newer draft exists                | Yes, the sent version, until the draft is sent     |
| A newer version was sent                      | Yes, only the newest: the one before is `replaced` |
| Paid mark undone (B421), also `wentOutPaid`   | Yes                                                |
| Its email failed (B451), or it was resent     | Yes: the email changes nothing about the money     |
| Job not done yet, or canceled after the send  | Yes: `payInvoice` takes both                       |

- There is no void status: only `draft`, `sent`, `paid`, `replaced`
- A job never has two `sent` versions, or a `sent` and a `paid` one (send, pay and undo run under the
  job's lock). A unique index now holds the first, as `invoices_one_paid` does for paid
- The rule is written once in SQL, in the door `documents.unpaid_invoices`

**Needs you** is narrower: an unpaid **done** job. An invoice sent ahead of the visit must not pull a job
out of its day, and a canceled job has no way out of the list but a false "paid".

## Contract (`packages/shared/src/contract/jobs.ts`)

Not in this commit: the new answer fields are required, so types and the drift test break until the API
serves them. `test-writer` adds it as written here with the red tests, runs `pnpm contract`, and adds
`unpaidInvoice: null` and `unpaidCents: 0` to the typed test builders of web and phone.

```ts
// in jobFiltersSchema: both lists, and the Excel export through searchJobs
unpaid: z.literal(true).optional().describe("Only jobs with a sent invoice not marked paid"),

/** A job's sent invoice that is not marked paid: what Mark paid needs. */
export const unpaidInvoiceSchema = z.object({
  id: z.uuid().describe("The sent version: payInvoice takes it"),
  number: z.int(),
  totalCents: z.int().describe("What the customer owes, tax too"),
});

// in jobListItemSchema: both lists
unpaidInvoice: unpaidInvoiceSchema
  .nullable()
  .describe("Null when nothing is owed, and without job.close in the business"),

// searchJobs: in each of totals[]
unpaidCents: z.int().describe("Sum of the unpaid invoices of the matching jobs"),

// searchJobsTable
/** Why a row is under Needs you in the Jobs table: Today's reasons, and unpaid. */
export const tableReasons = [...needsYouReasons, "unpaid"] as const;
// row: needsYou: z.enum(tableReasons).nullable()
// body:
withUnpaid: z.literal(true).optional().describe(
  "This app knows unpaid: unpaid done jobs come under Needs you with the reason unpaid, and their money is in unpaidCents. Left out, the reasons, groups and money are as before",
),
// totals: unpaidCents: z.int().describe("Unpaid invoices; 0 without withUnpaid")
// totals.totalCents: "paidCents plus unpaidCents plus stillToDoCents"
// totals.paidCents: "Amounts of done jobs, but with withUnpaid the unpaid ones"
```

- `packages/shared/src/index.ts` exports `tableReasons`, `unpaidInvoiceSchema`, type `UnpaidInvoice`
- `needsYouReasons` does not change: Today (`todayReasons`) spreads it, and an old app fails on a new one
- **Why `withUnpaid`**: installed phones read the answer with a strict enum (B511), so a new `needsYou` value
  would break their whole Jobs tab. A new meaning of `paidCents` is breaking too (http-contract,
  Versions). Only an app that asks gets either. The phone does not ask yet
- Routes, access, errors and the other fields stay. No new error code

## Money: each job counts once

With `withUnpaid`, a job's money is, in this order:

1. Unpaid: its invoice's total, in `unpaidCents`, whatever the job's status
2. Done: `amountCents`, in `paidCents`. A done job with no invoice, or only a draft, still counts as paid
3. Canceled: 0
4. Open: its quote, in `stillToDoCents`

So Paid + Unpaid + Still to do = Total, and a band's `totalCents` adds up the same money as its rows show.
The invoice's total can differ from the job's amount (tax, other lines): the row, the strip and the Mark
paid check all show the invoice's. Once paid, the row shows the job's amount again. No split, ledger
entry or job amount changes.

`searchJobs`: `amountCents` keeps its meaning (all done jobs); `unpaidCents` stands beside it and is
not part of it. The price filters (`minAmountCents`, `maxAmountCents`) stay about the done amount.

## Order and pages (`searchJobsTable`)

- Reasons in order: late, no tech, not closed, unpaid. A late job with an invoice sent ahead stays `late`.
  Inside unpaid the oldest start is first
- Place numbers must not move: a cursor may cross a deploy, and the version still running takes only 0
  to 5. So unpaid is place 2 with `days_ago` 1: after not closed (2, 0) and before today (3)
- `unpaid` is a tab, like `statuses` and `needsYou`: `needsYouJobs` leaves all three out

## Database

Two migrations, later than every file on `pre-develop` and in open PRs. No table, column or RLS change.

1. **Index only** (indexes stand alone, `migrations.md`): `create unique index if not exists
   invoices_one_unpaid on documents.invoices (business_id, job_id) where status = 'sent' and deleted_at is null`
2. **Functions**
   - `documents.unpaid_invoices(businesses uuid[])`: the door. `business_id, job_id, invoice_id, number,
     total_cents` of every unpaid invoice in those businesses. `stable`, checks no right, granted to no
     one. `jobs` never names a table of `documents`
   - `jobs.list_row` takes the unpaid invoice (jsonb or null) as a fourth argument and answers it, so both lists
     keep one row. Drop and create; only the two lists call it
   - `jobs.search_jobs`: last argument `only_unpaid boolean default null`
   - `jobs.jobs_table`: last arguments `only_unpaid boolean default null, with_unpaid boolean default null`.
     Drop and create, as `20261223232000`: the defaults keep the running version working
   - `jobs.matching_jobs` and `jobs.needs_you` stay as they are. Today uses the second
   - Revoke and grant every new signature; update `tests/business_isolation.sql`

**Cost**: the door is called once per search, in a `materialized` CTE, for the asked business or all the caller's, and
joined to the matched jobs by hash. Never once per job. It reads only the unpaid rows through
`invoices_one_unpaid` (a handful, whatever the number of jobs or old invoices). Give it a small `rows` hint:
the default 1,000 misleads the planner. `hot_query_plans.sql` gets its check, with paid and replaced invoices on
most seeded jobs.

## Permissions

| Who                                    | `unpaidInvoice`, `unpaid`, `unpaidCents`                     |
| -------------------------------------- | ------------------------------------------------------------ |
| `job.close` and `job.view_all` (owner) | Every job of the business                                    |
| `job.close` only (a tech)              | Own jobs, in `searchJobs`; they can already read that bill   |
| No `job.close` in the business         | Null, the filter finds nothing, 0. A done job counts as paid |
| Not in the business                    | 404 as today                                                 |

It is the right of `getJobInvoice` (`jobs.estimate_job`), checked live. The lists pass the door only
`platform.my_business_ids_with('job.close')`, and join it only to jobs the caller already sees. Two
businesses never mix: the join is on business and job.

## Web: the page

| Part              | What changes                                                                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Every table read  | Sends `withUnpaid: true`                                                                                                                 |
| Views             | All jobs, Needs you 3, In progress, **Unpaid**, Canceled. Unpaid sends `unpaid: true`, no number on it                                   |
| Strip             | Jobs, Total, Paid, **Unpaid** (amber above $0), Still to do. Under 900 px "8 jobs · $835 paid · $95 unpaid"; the last part only above $0 |
| Amount of a row   | Any row with `unpaidInvoice`: its total over an amber "Unpaid", also open and canceled ones                                              |
| Button of a row   | The one of its reason first (Assign tech, Call). Else **Mark paid** when `unpaidInvoice` is there                                        |
| Empty Unpaid view | "No unpaid jobs", "Invoices you sent that aren't paid yet show here."                                                                    |

**Mark paid** uses the invoices feature's flow, through its door:

- `features/invoices` exports a hook and its check, `useMarkPaid` and `MarkPaidCheck`. They reuse
  `InvoiceCheckDialog` (its `invoice` narrowed to number and total), `markPaid`, `useOneAction`,
  `useActionKeys`, `refusalText` and `checkProblem`. `confirmPaid` in `use-invoice-actions.ts` shares the
  "answered but not paid any more" rule. No second dialog, no new words for it
- The row has the id, number and total, so opening the check reads nothing
- Mounted once on the Jobs page, not per row. A press opens no job panel. Confirm needs a payment method
  picked and a connection; one `payInvoice` at a time, the same key for a try again
- After: the check closes, a line over the table says "Invoice 1042 is marked paid", `["jobs"]` is read again
  (list, open panel, invoice card). The row goes to its day, or leaves the Unpaid view
- Refused (`invoice_paid`, `invoice_replaced`, 403, 404): the check closes, the line says why, the list is read again.
  Any other failure keeps the check open with its line
- Focus: back to the pressed button, or to the page title when the row's button is gone
- A business change closes the check; a late answer then shows nothing

## Files the web part leaves alone

PR #870 changes `JobDrawer`, `CancelDialog`, `PartsConfirmDialog`, `EditJob`, `PhotoOverlay`, `WhoCanTakeIt` and
`OverPanel`. Here: `jobs.ts`, `table.ts`, `JobsTable`, `JobsToolbar`, `pages/jobs-page.tsx`, `hooks/use-jobs.ts`.
`InvoiceCheckDialog` also shows a dialog: #870 may touch it, so merge `pre-develop` before the build.

## Decisions (autopilot, small and reversible)

- Unpaid needs you at once, with no days to wait: the picture has no such rule and a mark is one press
- Unpaid is a view, not a chip, so it never holds together with a Status choice, as the other views
- The Status choice Done still shows paid and unpaid done jobs
- The Excel export takes `unpaid` too, as it shares the filters; no button offers it and it gets no column
- The invoice's details (lines, email state) stay on its page. The row only says what Mark paid needs

- Build: `jobs.my_unpaid_invoices` holds who may know of an unpaid invoice, so both lists share the rule.
  `NoticeLine` joins the invoices door: the line over the table is the invoice page's own
- Build: a 404 has its own words, "This invoice can't be marked paid any more": the invoice page's line says
  "This is the invoice as it is now", and none shows here
- Build: a check opened again is a new action with a new key; Confirm in the same open check keeps its key.
  The line goes when a view or filter is picked
- Build: "No unpaid jobs" shows only when nothing else is on; with a search it is "No jobs match these filters"

## The unique index can't fail on saved rows

Only `documents.*` functions write invoices, each under the job's lock. A new version starts only from the
newest one, when that is not a draft and no version is paid. Its send first makes the version before it
`replaced`, and is refused while a version is paid, so an undone paid mark never stands beside a newer sent
one. Were a row wrong all the same, the migration stops the deploy and the running version stays.

## Questions for Edan (not blocking)

- A canceled job with a sent invoice stays in the Unpaid view and total for good, unless it is marked paid.
  Should the owner be able to void an invoice? Built: it never shows under Needs you

## Proposed backlog rows (the run adds them)

- Phone: Unpaid chip, reason and Mark paid in the Jobs tab (send `withUnpaid`), after B563
- Today: unpaid jobs under Needs you, web and phone
- Void an invoice (question above)

## Touches

`packages/shared/src/contract`, `packages/shared/src/index.ts`, `apps/api/openapi.yaml`,
`apps/api/src/modules/jobs`, `apps/web/src/features/jobs`, `apps/web/src/features/invoices`,
`apps/web/src/i18n/en.ts`, `apps/web/test`, `apps/mobile/src/features/search`, test builders in `apps/mobile` and `apps/api/src/modules/analytics`,
`supabase/migrations` (new files), `supabase/tests`, `supabase/AGENTS.md`, `apps/web/AGENTS.md`,
`agent-os/product/architecture.md`, `agent-os/product/glossary.md`. Tables: an index on `documents.invoices`.
