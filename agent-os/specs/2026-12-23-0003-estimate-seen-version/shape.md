# Shape: an estimate decision checks what the person saw (B417)

## Scope

Backlog B417, from the review of #692. Parent spec: `2026-12-22-2100-estimate-by-hand` (B385).
There the owner sends `totalCents`, so a changed price is refused. A change that keeps the total
(a line's text, two lines swapped for others with the same sum, the note, the valid days) is not.
An approval can't be undone, so the owner may only decide the estimate they had on the screen.

API, contract, database and the web's call. The web estimate page (B334, #734) is the only app
that calls this route.

## Web (`apps/web/src/features/estimates`)

- Confirm sends the `totalCents` and `updatedAt` of the estimate the check showed, never of a
  later read
- 409 `estimate_changed` is handled as `total_changed`: the check closes, the page reads again and
  a banner says "This estimate changed. Check it, then try again." Nothing is decided by itself

## Contract (`packages/shared/src/contract/estimates.ts`)

`decideEstimateByHand`, POST `/v1/estimates/{estimateId}/decide`: path, access (`job.view_all`)
and answer stay as they are.

| Change     | What                                                                              |
| ---------- | --------------------------------------------------------------------------------- |
| body field | `updatedAt`, optional: the `updatedAt` of the estimate shown, sent back unchanged |
| new error  | 409 `estimate_changed`: the total is the same, but the estimate changed since     |

- **Order**: 404 `not_found`; the same decision again answers 200; 409 `already_decided`;
  409 `job_closed`; 409 `estimate_replaced`; 422 `no_lines`; 409 `total_changed`;
  409 `estimate_changed`. A changed price keeps its own, clearer code
- **Optional**: `standards/api/http-contract.md` (Versions) calls a new required field breaking.
  Left out, the route works as today (total only)
- **Format**: ISO UTC with exactly 3 decimals, as every answer writes it. Anything else is 400

## Precision

Postgres keeps microseconds (`10:00:00.123456`); the API answers milliseconds, cut and not
rounded (`utcTime`: `10:00:00.123Z`). A plain `=` would refuse almost every honest decision. So the
database cuts its own value the same way: `date_trunc('milliseconds', updated_at)` must equal the
time sent. Equal, not "at or before": `updated_at` is the start of the edit's transaction, so an
edit that waited on the lock can save an older time than the one the person saw.

Left over: two edits that start in the same millisecond, with the owner's read between their
commits, look the same. Accepted: `totalCents` still guards the price.

## Database (`supabase/migrations/20261223120000_estimate_seen_version.sql`)

- `jobs.decide_estimate_by_hand` gets a sixth argument, `seen_at timestamptz default null`; null
  skips the check. A new argument list means `drop function` and `create` in the one migration
  file, with the revoke and the grant to `jovi_api` again. The default keeps the API version that
  is still running working: its call with five arguments finds the new function. Never leave both
  versions: one function, one set of rules
- The check runs after `total_changed`, on the row read again under the job's lock (`current`
  from `find_estimate(..., true)`), never on the first unlocked read. `editEstimate` takes the same
  lock, so an edit is either seen by the check or refused after it (`estimate_frozen`)
- No table, column, index or audit change. `editEstimate` always updates the `jobs.estimates` row
  in the transaction that replaces the lines, so `updated_at` moves with every line change

## Repeats

- Same `Idempotency-Key` and body: the first answer, though the decision itself moved `updatedAt`.
  The same key with another `updatedAt` is another request: 409 `idempotency_key_reused`
- New key, same decision, old `updatedAt`: 200 with the first decision, because that rule comes first
- A refusal does not use up the key

## Decisions (autopilot, small and reversible)

- Any change counts, not only lines: the note and the valid days are part of what the customer
  heard. So a send, or an edit that saved the same values, also asks for a new read: one extra tap
- `totalCents` stays required
- Only the decision by hand. The email link decides a sent copy, which is frozen

## Out of scope

- See `acceptance.md`
