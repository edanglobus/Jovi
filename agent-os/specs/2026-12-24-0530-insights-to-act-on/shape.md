# Shape: unpaid money by age, and estimates that became jobs (B463)

Parent: `2026-12-22-2030-insights-v4` ("Money to act on"), approved by Edan on 2026-12-22. Picture:
`design/v4/insights/web-insights.png`, the row under the four numbers. Backlog B463, API and web.

## Scope

- One read, `getMoneyToActOn`, in the analytics module
- Two cards on web `/insights`, between the four numbers and Job types: Unpaid, and Estimates
- `/jobs?view=unpaid` opens the Jobs table on its Unpaid view, for "See unpaid jobs"

## Slice

B463 with B465 is well over one PR (`git/pull-requests.md`: about 400 lines), so this PR is B463 only.
The third card, "Customers who come back", opens a page that isn't there yet: card and page come together.

- Left for B465, web: that card, the page and Call again (`web-returning-customers`). Its API is there (B464)
- New backlog row, phone: the Unpaid and Estimates cards of `phone-insights` (after B575 makes room in the bundle)
- New backlog row, web: a Jobs view of jobs with a waiting estimate, then the card's "Follow up on 2" opens it

## Contract (written: `packages/shared/src/contract/analytics.ts`)

| id                | method, path                       | access               | input        | errors                                                            |
| ----------------- | ---------------------------------- | -------------------- | ------------ | ----------------------------------------------------------------- |
| `getMoneyToActOn` | GET `/v1/insights/money-to-act-on` | `analytics.view_all` | `businessId` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` |

Answer 200 `moneyToActOnSchema`: `timeZone`; `unpaid` {title, invoices, totalCents, ages}; `estimates` {title,
results}. Sums only: no customer, job, invoice or tech, so `customer.view` is not asked. A route of its own,
because these are today's numbers and `getOwnerInsights` answers a month or one tech. `test-writer` adds it to
`analyticsRoutes` and runs `pnpm contract`.

## Rules

**Unpaid** is the glossary's word and `documents.unpaid_invoices`' rule, asked and not written again: a sent
invoice not marked paid. The total is the one the Jobs table shows on Unpaid.

- Age: days from the day the current version was sent to today, both in the business time zone
- 0 to 7 days, 8 to 30, over 30. The picture says "Under 7 days", which leaves out day 7: the row says
  "Up to 7 days"

**Estimates**: the last 10 sent, one per job (its newest version that is not a draft), newest `sent_at` first.
Business dates and months play no part. Each has one result:

| Result       | Label    | When                                                                    |
| ------------ | -------- | ----------------------------------------------------------------------- |
| `became_job` | Approved | approved, or sent with no answer and the job is done                    |
| `declined`   | Declined | declined, or sent with no answer and the job was canceled               |
| `waiting`    | Waiting  | sent with no answer and the job is open, also past its valid until date |

- The customer's own answer wins over the job: an approved estimate on a canceled job stays approved
- An estimate approved or declined by hand (B385) and never sent is not counted: the card is about sent ones. When
  an earlier version was sent, it counts with its answer, by the day of that last send
- With no answer, a job canceled as "Made by mistake" is not counted, as in What got away
- A draft newer than a sent version changes nothing until it is sent

## Database

New migration `20261224130000_money_to_act_on.sql` (check at build: later than `origin/pre-develop` and open
PRs). Functions only; it replaces none, so it can't clash with #877.

- `documents.unpaid_sent(business)`: `sent_at`, `total_cents` of each row of `documents.unpaid_invoices`, joined
  to the invoice by id. Door, granted to no one
- `jobs.last_estimates(business, how_many)`: `result`, `total_cents`. Door, granted to no one. Uses
  `jobs.cancel_kind`
- `analytics.money_to_act_on(business, estimates_counted)`: security definer, `jovi_api` only. Membership, then
  `analytics.view_all`, both live, as `analytics.owner_insights`. Answers the unpaid sums per day of age and the
  estimates
- `domain/money-to-act-on.ts` puts days in ages, adds up and picks the titles, with no database
- The two doors go in `product/architecture.md`

## Web

- `hooks/use-money-to-act-on.ts`: its own read beside the month's. Not asked under 10 jobs ever or on a tech's
  page. While it loads: two gray boxes. When it fails: one card says so with Try again; the rest of the page stays
- Both cards are as of today. On an earlier month their small line says "Unpaid today" and "Estimates today"
- Unpaid: title, bar, a row per age with its count and money. "See unpaid jobs" shows when something is unpaid
  and Jobs shows this business (`viewAllBusiness`) and the person has `job.close` there: without it Jobs says
  nothing of invoices
- Estimates: title, a square per estimate (solid, striped, gray), a row per result. No button: no list
  shows estimates by their answer today, and there are no dead links
- Parts: `SplitBar` gets a way to leave its words out, `BarList` rows a small square in the bar's tone. Both in
  `@jovi/ui/web`, used by both cards; `CHART_TONES` gets what the ages need
- Words in the web's `en.ts`, not in `@jovi/shared`: the phone would load them before it has the cards
- `/jobs?view=unpaid`: the URL sets the view when the page opens or the URL changes. Picking another view,
  Clear all or a business change leaves the URL as `/jobs`. Any other `view` is dropped, and `view` with a month
  drill is the drill

## Decided at build

- `SquareRow` is a new part: `SplitBar` would stretch three estimates over the whole card
- Orange is a new token, `chart/late` (`warning/500`), as charts use only `chart/*`
- "1 of your last 10 became a job", in the singular
- A month with no job yet still shows both cards under its empty words: the money is from the months before
- Moving away from Unpaid adds to the browser's history, as leaving a month drill does: Back opens Unpaid again

## Watch at build

- #870 changes `apps/web/src/features/jobs` too, but not `drill.ts`, `use-jobs.ts` or `jobs-page.tsx`, the files
  this needs. `en.ts`: own lines only
- The contract is in the phone bundle, which has about 15 KB left: this adds about 2 KB. Don't raise the cap

## Out of scope

The phone, B465, reminders to customers who owe, a list of estimates, any change to what unpaid means.
