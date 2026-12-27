# Shape: marks no one can forge (B843)

Four rules on `jobs.jobs` and the sent estimates let one function through: they read a setting and check that
`current_user` is that function's owner. Any role can set a setting, and inside any definer function `current_user` is
the owner. So a role that sets the setting and calls another door walks through. No door does such a write today: this is
hardening. No route, contract, answer, right or word changes.

## The mark

As `jobs.copying` (B661) and `platform.acting_person` (B662): a row by transaction id in a table no role may touch.

`platform.open_marks`: unlogged, `txid xid8`, `mark text`, `subject uuid` (null allowed), primary key `(txid, mark)`, RLS on, no
policy, every right revoked from `public, anon, authenticated, service_role, jovi_api`. No `business_id` and no audit
trigger: never seen committed. In `platform`, as invoices have the same weakness (below) and may not use a table of `jobs`.

| Function (invoker, granted to no one)  | Does                                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `platform.open_mark(mark, subject)`    | inserts the row of this transaction; a mark already open fails (23505)                                  |
| `platform.close_mark(mark)`            | deletes it                                                                                              |
| `platform.mark_is_open(mark, subject)` | this transaction has it, with `subject is not distinct from`: null matches only a mark opened with null |

The marks keep the names of the settings, so a search finds both sides:

| Mark                 | Subject                                 | Opened by, round one update   | Read by                                               |
| -------------------- | --------------------------------------- | ----------------------------- | ----------------------------------------------------- |
| `jobs.correcting`    | the job (new: the setting named none)   | `jobs.correct_amount`         | `lock_closed_money`                                   |
| `jobs.taking_back`   | the job, as today                       | `jobs.take_back`              | `check_status_move`                                   |
| `jobs.closing_early` | the job, as today                       | `jobs.close_job_as`           | `check_status_move`                                   |
| `jobs.erasing`       | null, as today: many jobs and estimates | `jobs.erase_customer_details` | `lock_closed_money`, `estimate_erasing`, `guard_copy` |

`jobs.closing_early` is not in the backlog row. It is in: same weakness, and `check_status_move` is rewritten anyway.

## Functions the migration replaces

`20261230170000_marks_no_one_forges.sql`. Copy each body from its newest definition and change only the setting lines:

- `jobs.erase_customer_details` from `20261224080000`, `jobs.correct_amount` and `jobs.close_job_as` from `20261227090000`,
  `jobs.take_back` from `20261218160000`
- `jobs.check_status_move` from `20261223227000`: already definer
- `jobs.lock_closed_money` from `20261227090000`: becomes `security definer`. `service_role` may update `jobs.jobs` but not read
  the mark, so as invoker it would get 42501 in place of 55000. A trigger function can't be called, so no one gains a right
- `jobs.estimate_erasing` from `20261222140000`: only asks the mark. Stays invoker: only its owner may run it, and no role
  has a grant on the estimates
- `jobs.guard_copy` from `20261229130000`: asks the mark; its check of the exact values stays as a second wall

`jobs.take_back` and `jobs.close_job_as` stay invoker: granted to no one, only definer doors call them.

**Dropped**: triggers and functions `guard_taking_back` and `guard_closing_early`. They only refused a setting set by someone
else. Nothing reads the setting now, so `check_status_move` refuses that move itself: 23514, as without the setting (was
42501). The PR says so (`database/migrations.md`): no data goes and no app code names them. Drop them first in the file: the lock lets
running writes on `jobs.jobs` end. A correction, take back, early close or erase caught in the middle can fail once, saves nothing and can be repeated.

## Cases

- **Two marks at once**: one row each. Two calls in one transaction (a tech turned off gives many jobs back): each opens
  and closes its own
- **Rollback or an error inside a savepoint**: the row goes with the work, as a local setting did. The txid is the top
  transaction's inside a savepoint too
- **No handler between open and close**: that rule stays in the comments, else a mark could stay open
- **At once**: another transaction has another txid and never sees an uncommitted row; no lock is shared
- **What the triggers of the update see**: the row is an earlier command, so it is visible; triggers deferred to commit
  see the mark closed. Both as today

## Tests that set a setting

Ten fixtures play a correction by hand: `customer_last_amount`, `job_closed_notice`, `month_breakdowns`, `month_by_area`,
`month_numbers`, `more_breakdowns`, `owner_insights`, `returning_customers`, `tech_pay`, `tech_pay_days`. All run as the owner and
change one job. Swap the two lines, no helper needed, no assertion changes:

```sql
select platform.open_mark('jobs.correcting', <the job of the update>);
select platform.close_mark('jobs.correcting');
```

- `job_closed_notice.sql` is in PR #1054 too: only those two lines and the comment above them
- `ledger_balance.sql`, `customer_erase_cancel_reason.sql`, `owner_close_early.sql`: they forge a setting on purpose and stay
  as they are. The last one finds the functions by the text `jobs.closing_early`, still there as the mark's name
- `hand_back.sql`: its forged move answers 23514, not 42501. Still refused
- `passed_jobs.sql`: the erase line opens the mark; the setting alone now opens nothing
- `business_isolation.sql`: `platform.open_marks` joins the named exceptions

## Left out

- `documents.erasing` (invoices) has the same weakness: propose a backlog row. It needs only new bodies for it and
  `documents.erase_customer_details`
- `jobs.event_point`: data for one event row, not a mark. It opens nothing
- `jobs.copying` and `platform.acting_person` keep their tables
- PR #1054 replaces `move_status_as`, `can_close_done`, `work_view`, `close_job_link` and `close_view_job_link`: none is touched here
