# Shape: Today API (B375)

Today on the phone (B352) and the web (B346) shows what needs the owner first, then each tech, then
the day in one line. Source, already approved: `../2026-12-22-0900-ux-review/` (`shape.md` changes
1 and 8, "Rules for the build"), pictures `design/v4/ux-review/phone-owner-today.png` and
`web-today.png`.

## The change

`getBoard` (`GET /v1/board`) already is the owner's Today, so it grows; nothing is removed or renamed.
New fields:

| On the screen                       | Field                                                   |
| ----------------------------------- | ------------------------------------------------------- |
| Needs you · 3                       | `needsYouCount`, rows in `needsYou` (first 50)          |
| Assign / Call / Review / Settle up  | `reason`, with the button's data on the same row        |
| Mike is 41 min late                 | now minus `lateSince`                                   |
| 2 jobs not closed, from yesterday   | one `not_closed` row: `jobs`, `sinceDay`, `techName`    |
| Dani owes $310, 6 jobs since Friday | `balance` row: `balanceCents`, `jobs`, `settledAt`      |
| Your techs                          | `techs`: `now` (job and start), `freeUntil`, `phone`    |
| Jobs today, Booked, Techs owe you   | `totals`, `settleUpOn`                                  |
| Collected                           | `revenueCents` and the done jobs in `closed`, as before |
| Later today                         | `today`, as before                                      |

## Reasons, in order

| Reason       | When                                                          | Button (its data)             |
| ------------ | ------------------------------------------------------------- | ----------------------------- |
| `late`       | `jobs.needs_you`                                              | Call (`techPhone`, else none) |
| `no_tech`    | `jobs.needs_you`                                              | Assign (`job.id`)             |
| `not_closed` | `jobs.needs_you`, all such jobs in one row                    | Review (`job.id`, the oldest) |
| `question`   | A tech's open ask on a line (`ledger.fix_requests`)           | Review (`job.id`)             |
| `balance`    | Today is the settle-up day (B195) and the balance is not zero | Settle up (`techId`)          |

## Decisions (autopilot, small and reversible)

- Extend `getBoard`, not a second route: same screen, same right, same live signal (B122)
- The live signal covers jobs only. Questions, settle-ups and who takes jobs now refresh on the
  next load; a signal for them is a follow-up row
- The API folds jobs not closed into one row, as both pictures do, so web and phone show the same
  rows and the same count. Every other reason is one row per job, ask or tech
- The order is the UX review's rule: late before no tech. The phone picture shows no tech first
- `no_tech` keeps the B371 rule: a job planned for a later day counts too
- A balance row shows both ways: below zero the tech owes, above zero the business owes the tech
- `now` is the job the tech last set off to or reached today; else the earliest accepted job of today
  whose start has passed. A job left open from an earlier day is in Needs you, not `now`, so that
  tech reads free, as on the web picture
- `freeUntil` is the start of the tech's next accepted job today, null when there is none or when
  `now` is set
- `available: false` marks a tech who is off (B149), so the screen does not call them free
- Techs are the people who can take jobs now (`identity.accepter_ids`), by name
- Totals count jobs that start today, canceled ones left out. Booked is the amount of a done job and
  the quoted price of an open one, as in the Jobs table groups
- `settleUpOn` is a date, not `settleUpDaySchema`: that lives in the identity contract, which already
  imports the jobs one
- The web's schedule list with prices keeps reading `getCalendar`

## Permissions

`job.view_all`, checked live, as today. Phones only with `team.manage`. `question` and `balance`
rows and `totals.techsOweCents` only with `balance.view_all` and `balance.view_own`, both as
`ledger.balances` asks; without one the rows are missing, the total is null and the rest still shows. Customer names as on the board (`customer.view`).

## Database

`supabase/migrations/20261222230000_today_api.sql`, functions only. `jobs.today_at(business, at)`
takes the moment, like `jobs.board_at`; `jobs.board` answers both. Open jobs are read once through
`jobs_business_open`, today's through `jobs_business_start`. New doors, granted to no one:
`ledger.open_balances` (the sum of `ledger.balances` in one pass, a test holds them equal), `ledger.open_questions`,
`identity.settle_up_weekday`, `dispatch.is_available`.

## Touches

The migration, `packages/shared/src/contract/jobs.ts`, `apps/api/src/modules/jobs`,
`apps/api/openapi.yaml`, `supabase/{AGENTS.md,tests}`. Web and phone only in test data (a `Board`
has more fields). `biome.json`: `openapi.yaml` passed Biome's 1 MiB file limit, so the limit is 2 MiB.
