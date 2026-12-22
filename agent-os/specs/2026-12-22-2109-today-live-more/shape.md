# Shape: B420: the owner's web Today refreshes live when offers, team or business settings change

Follow-up of B413 (`../2026-12-22-2101-today-live-signals`). After it an open web Today still sees
these up to 60 seconds late: an offer passed or sent to one more tech, a tech who joins, leaves or
is turned on or off, and a new time zone or settle-up day.

## The change

One migration, `20261223080000_today_live_more.sql`. No route, web, policy or grant change: the web
already watches the business's `jobs.board_changes` row and asks `/v1/board` again.

**1. Three more tables signal**, only on what the board answer (`jobs.board_at`, `jobs.today_at`) reads:

| Table                  | Read by the board as                     | Signal on                                                   | Not on                                               |
| ---------------------- | ---------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------- |
| `dispatch.job_offers`  | `offered_to`: open offers of a job       | insert, delete, an open offer closed or a closed one opened | sent again (`sent_at`), one closed answer to another |
| `identity.memberships` | the tech list and names, who can accept  | insert, delete, `active`, `deleted_at` or `role_id` changed | `tech_percent`                                       |
| `identity.businesses`  | the day (`time_zone`) and `settle_up_on` | `time_zone` or `settle_up_weekday` changed                  | name, phone, address, Google place, default percent  |

`identity.businesses` has `id`, not `business_id`, so it gets its own small trigger function,
`jobs.signal_business_change()`. The other two use `jobs.signal_board_change()`.

**2. Every signal trigger, the older ones too, now runs at commit** (`constraint trigger ...
deferrable initially deferred`), so the signal row is the last lock a transaction takes. See Locks.

**3. Every business gets its signal row now.** New businesses get one when the owner's membership is
made. So the first signal never has to insert the row and wait on the business row (foreign key).

**4. One transaction writes the row once.** Both functions skip the update when this transaction
already wrote the row. See Locks.

## Write paths checked

- **Send** (`dispatch.send_offers`): a new job becomes offered, so the job signals already. A job
  already offered and sent to one more tech changes no job: only the offer signals
- **Pass** (`dispatch.decline_offer`): no job write, so only the offer signals
- **Accept, assign, cancel, hand back, pull back, take back**: write the job too, one signal more in
  the same transaction. A late accept that closes its own offer signals once for nothing: harmless
- **Expire**: no such write exists. An offer stays open until answered or closed
- **Join, turn on, turn off, leave, erase, delete account**: membership insert or update.
  `identity.create_business` signals too; nobody watches yet, and it makes the row
- **Details** (`identity.update_business`): one update. `identity.set_business_split`: no signal
- **Close a business** (`deleted_at`): no signal of its own. Nobody may read the row any more

Not covered, no way in the app to do it alone: a person's name or phone (`identity.users`; a join
fills an empty name and also writes the membership), role permissions, job type names. The 60 second
check covers them.

## Locks

All writers of one business share one signal row. B122 took it in the middle of the transaction, so
two transactions could wait on each other:

- Turning a tech off holds the row after the first job goes back, then wants the tech's second job;
  the tech setting off on that job holds it and wants the row. **This deadlock exists today**
- An accept holds the row, then closes the other techs' offers; turning one of those techs off holds
  their offer and wants the row. **Also today**, when that tech has an accepted job
- New with these triggers if they ran at once: turning a tech off would hold the row from its first
  write, against every pass, accept and status move. Many techs answer one offer, so this would happen

Both simpler versions were tried against the "Locks" tests: plain triggers, and only the new ones
deferred. Each deadlocked in two of them.

At commit is only half of it: the holder must also want no other lock. A turn off or an erase signals
more than once, and when a transaction updates a row it wrote itself, Postgres checks the row's
foreign key again. That takes a share lock on the business row, which `identity.update_business`
holds `for update` while it waits for the signal row at its own commit: a deadlock (found in
review, a time zone change against a turn off with one open offer, or an erase with two jobs). So
the second signal of a transaction leaves the row as it is, and the holder wants no other lock.
Deferring only the new ones is not enough: the job's own signal is in both circles above.

- **When a signal is skipped**: only if the row has this transaction's time (`now()`, its start) and
  its id (`xmin`). Time alone is not safe: two transactions can start in the same microsecond, and
  if the web asked between their commits, the second change would stay unseen up to 60 seconds. A
  skip by the same transaction loses nothing: all its changes and its one signal commit together
- A transaction that started earlier and commits later sets an older time. That is still an update,
  so Realtime sends it; nobody orders by the time

- Only `identity.delete_my_account` signals more than one business. Two people who share a business
  can't run it at once: it first takes each business's leave lock, in id order. The re-erase after a
  restore can too, but it runs alone, by hand
- `identity.update_business` locks the business `for update`. The signal's upsert locks
  that row only when it inserts (part 3) or updates the row twice (part 4)
- **Hard delete of a business** (by hand only, no route does it): the signals of its deleted rows run
  after the business is gone, so they are skipped. The check is a plain read and takes no lock
- The migration has a 5 second lock limit: dropping a trigger takes an exclusive lock on a busy table
- Waiting for the row at commit keeps the 3 second limit: the answer is 503 `database_busy` and
  nothing is saved, as for any other lock
- The row is held for less time than before, so writes of one business wait less

## Decisions (autopilot, small and reversible)

- Fix the lock order for all signals instead of leaving out offers and memberships
- One signal per changed offer, not per statement: a constraint trigger is per row, a send has a few
  techs, and the web asks at most once a second
- Six merged pgTAP files read a signal inside one transaction, or alter or truncate a table after
  writing it. They get `set constraints all immediate` at the start; no check changes
- A later migration that writes rows of these tables and then alters the same table in one file must
  put `set constraints all immediate;` first (Postgres: "pending trigger events")

## Touches

`supabase/{migrations,tests,AGENTS.md}`; triggers on `dispatch.job_offers`, `identity.memberships`,
`identity.businesses`, `jobs.jobs`, `ledger.fix_requests`, `ledger.settlements`,
`dispatch.availability`; rows of `jobs.board_changes`; a db test in `apps/api/src/modules/dispatch`.
