# Shape: Today refreshes live on questions, settle-ups and availability (B413)

Follow-up of B375 (`../2026-12-22-1807-today-api`). Today (`getBoard`) shows techs' questions,
balances and who takes jobs now, but the live signal (B122, `../2026-12-14-2359-web-live-board`)
comes only from job writes. An open web page sees the rest up to 60 seconds late.

## The change

The same signal, sent from three more tables. New migration `20261223010000_today_live_signals.sql`,
triggers only, all running the existing `jobs.signal_board_change()`, which bumps the one
`jobs.board_changes` row of the business:

| Table                   | Signal on                                             | Not on                      |
| ----------------------- | ----------------------------------------------------- | --------------------------- |
| `ledger.fix_requests`   | insert, delete, `answered_at` or `deleted_at` changed | a note cleared by an erase  |
| `ledger.settlements`    | insert (append-only: no edit, delete or undo exists)  |                             |
| `dispatch.availability` | insert, delete, `available` changed                   | the same choice saved again |

The web already watches that row and asks `/v1/board` again, so no web change. The phone does not
watch it: it asks every 4 seconds, as before. No route, column, policy, grant or function changes.

## Write paths checked

- **Ask** (`ledger.ask_fix`): one insert. Asked twice: no row, so no signal
- **Answer** (`ledger.answer_fix_requests`, on a correction): the correction updates the job first,
  so a signal already goes out. The trigger here covers any other way to answer or remove an ask
- **Settle-up** (`ledger.close_settlement`): one `settlements` row per settle-up, however many
  entries it takes. So no trigger on `ledger.settlement_entries` (one row per entry)
- **Close and correction** also move balances: both update `jobs.jobs` in the same transaction, so
  they signal already. No trigger on `ledger.entries`
- **Availability** (`dispatch.set_availability`): an upsert, so insert or update
- **Erase, delete account, re-erase after a restore**: clear only the note of an ask; they do not
  change what is open. No code deletes rows of these tables; a delete by hand still signals

## Who receives it

Only people with `job.view_all` in that business, checked by RLS on `jobs.board_changes`, as today.
A tech without it gets nothing, not even for their own ask or settle-up. The row has only
`business_id` and `changed_at`: no table name, reason, person or amount.

Someone with `job.view_all` but not both balance rights (the V2 dispatcher, or a custom role) also gets the signal. They
learn that something changed at that time, not what: `/v1/board` still leaves questions and balances
out for them. A second signal only for balance rights would need a new table and a web change.

## Floods and locks

- The web asks at most once a second, however many signals come. A tech has one open ask per job.
  Switching availability on and off does signal each time; saving the same choice does not
- Writes of one business wait for each other on its signal row, as job writes do since B122. These
  three transactions are short. Settle-up and correction both take the tech's week lock before the
  signal row, so the two can't block each other forever

## Decisions (autopilot, small and reversible)

- Same row and channel, not a new one: no client change, and nothing new to protect
- Plain row triggers, as on `jobs.jobs`. Each write here is one row
- `jobs.signal_board_change()` is reused by the other schemas as is, like `audit.capture_change()`
- Contract text: `question`, `balance` and `techsOweCents` say they need both `balance.view_all` and
  `balance.view_own`, as the API already does (review of #679). Text only, done with this spec

## Touches

`supabase/{migrations,tests,AGENTS.md}`; triggers on `ledger.fix_requests`, `ledger.settlements`,
`dispatch.availability`; `packages/shared/src/contract/jobs.ts` (text) and `apps/api/openapi.yaml`.
Not `apps/api/src/modules/jobs` or `jobs.estimates` (B385).
