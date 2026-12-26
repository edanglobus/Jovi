# Shape: an answer we cannot read is our error (B742)

Two leftovers of the reviews of #996. Both are ours to fix, and nobody notices either today.

## 1. A ZodError is a 500

`toAppError` turns every `ZodError` into 400 "Check the fields". Typed routes avoid that with `runHandler` in `route.ts`. The plain pages
have no such net, so a database answer their repo can't read is a 400, a `warn` line and no report.

**Affected**: `/email/unsubscribe/{token}` (GET, POST), `/r/{token}`, `/e/{token}` (GET, POST), `/logo/{token}` and the six handlers of `/j/{token}`.
No webhook route exists yet; one added later gets the rule for free.

**Rule**: a `ZodError` that reaches the error handler is our error: 500 `internal_error`, one `error` line, one report. Only the
place that reads the caller's input makes a 400, and it says so with an `AppError`.

| Who needs the 400 today                     | After                                                                               |
| ------------------------------------------- | ----------------------------------------------------------------------------------- |
| `mountRoute`: `params`, `query`, `body`     | Makes the same `AppError` itself: same status, code, message and `details`          |
| `runHandler` in `route.ts`                  | Not needed: the general rule says the same. Delete it                               |
| Pages: token and form                       | No change: `safeParse`, and their own 400 and 404 pages                             |
| `token.ts`, `queue.ts`                      | No change: each handles its own `ZodError`                                          |
| `toAppError(e).kind === "unavailable"`      | No change: 500 `internal` is not `unavailable`, so these pages throw it on as today |
| `http.test.ts` "turns a zod error into" 400 | The old rule: this one test changes to the new one, on purpose                      |

The person on the page sees the plain JSON "Something went wrong", as with any other bug there today.

### What the log and the report hold

A `ZodError`'s message and stack are its issues as JSON. They hold no received value, but they do hold record keys, unknown keys and any
text of a custom check, which can be a person's name or email. `scrub` finds emails and phones, not names.

So neither gets the raw `ZodError`. Both get a plain error that says only where and what kind, such as
`unreadable data at job.fields.0.value (invalid_type)`:

- From each issue only its `code` and its `path`. Never `message`, `keys`, `values`, `errors`, `issues` or the input
- A path part stays when it is a number or looks like a field name (`/^[a-z][A-Za-z0-9_]{0,39}$/`), else `*`. At most 5 issues
- The stack keeps only its `at ...` lines: they name the repo that failed
- The raw error is not its `cause`: the logger and a tracker follow causes
- The limit: a record key of one lower case word (`maria`) looks like a field name, so it stays
- One function in `platform/`, `safeError`, for every `ZodError`, also as a `cause` or inside an `AggregateError`. `serializeError` uses it
- The reporter is wrapped once where it is made (`safeReporter` in `server.ts`), so every caller is covered: the error handler, outbox, queue,
  listeners, pages and a crash. The fake reporter of the tests is wrapped the same way
- `last_error` of the outbox and the queue is saved through one function, `errorText`: `safeError`, then `scrub`, then the cut at 500

`custom_fields` is the only record in a repo's schema. Its keys are the business's field keys, not customer data.

The logo page's read had no schema: `logos.repo.ts` cast the row, so a wrong answer went on to Storage. `target` now reads its row with a
zod schema. Only that file. PR #1009 moves the same lines into a helper (`fileOf`): who merges second keeps the schema in the helper.

No route, contract or `openapi.yaml` change: 500 is already every route's answer to our bugs.

## 2. A replayed erase ends the open jobs

Live, `customers.erase` refuses with `has_open_job`, so an erased customer never has one. A copy from before the erase can have a job
that was open then. `customers.re_erase` clears the customer and leaves that job open: on the board, with a tech on the way to "erased".

`customers.re_erase` ends those jobs first, through a new door of jobs:

| Function                                                                           | Granted to | Does                                                     |
| ---------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------- |
| `jobs.end_open_jobs(business uuid, customer uuid, at timestamptz) returns integer` | no one     | Cancels each open job of that customer, answers how many |
| `customers.re_erase`, as `20261225230000`                                          | no one     | After its lock on the customer: the door, then as today  |

- Open is what `jobs.customer_has_open_job` says: not deleted, not `done` or `canceled`
- **Same trail as `jobs.cancel_job`**: status `canceled`, the tech stays on the job, `dispatch.cancel_offers` closes the offers (which ends job
  links), and the triggers write the event, the audit rows and the month's stats. No money moves
- **Not** through `jobs.cancel_job`: it asks for a signed-in caller and tells the tech. The door calls no `messaging` function, so there is
  no notification, email, push or outbox row. The board's "reload" signal still fires; it holds ids only
- `closed_by` and the event's person are null: no person did it. `closed_at` is `at`, the listed erase, like the customer's `deleted_at`:
  the job had ended by then. `cancel_reason` is null, as on every canceled job of an erased customer
- Jobs are locked in id order, before their offers. A second run finds none and writes nothing
- `re_erase` also answers true when it only ended a job, so the printed count tells the truth
- `customers.erase`, `platform.re_erase` and `re_erase_counts` don't change

### The restore check

`restore-check.mjs` compares row counts after the replay. Ending a job may add rows to `jobs.job_events`, `analytics.monthly_stats` and
`jobs.board_changes`, so these three join `MAY_GROW`. Fewer rows still fail. Its **erased** check also counts the open jobs of a listed
customer and fails above 0, ids and counts only.
The script is in the backup image, so the image tag in `infra/terraform/envs/*.tfvars` moves with it (`node scripts/backup/image.mjs --write`).

## Migration

One file, `20261228110000_re_erase_ends_open_jobs.sql`, `lock_timeout` 5 s: the new function, `customers.re_erase` again, `revoke` from every
role. No table, column, policy or grant. **Way back**: the old body of `customers.re_erase`.

Not touched, as PR #1019 works there: `apps/api/src/platform/db.ts`, `param-types.ts`.

## Decisions (derived, small and reversible)

- Fix the rule in one place, not in each page: a page added later can't forget it
- End as canceled, not done: done needs money and would write ledger lines
