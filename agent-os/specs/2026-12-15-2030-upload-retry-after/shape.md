# Shape: Upload start retries and Retry-After (B223)

## Scope

B202 (`specs/2026-12-15-1600-upload-limits`) counts every `POST /v1/attachments`
(`startAttachmentUpload`) call against `attachment_start_per_user` (60 per person in 15 minutes),
the same id again too. Its review left two gaps (backlog B223, from B202's "Out of scope"):

1. The phone's offline outbox (B171) re-asks a link for the same file id on every round, so a
   person with a long queue spends the start budget on retries and is refused new files
2. The 429 says "try again in a few minutes" but gives no time; HTTP has `Retry-After` for that

B178 (`specs/2026-12-15-1948-shared-rate-limits`) moved this limit onto the shared Postgres store
(`platform/rate-limit.ts`). This slice builds on that store. Only the start route changes.

## Rules

- **New id vs retry** (one atomic `take`, before the database, after `assertCan`):
  `take([seen, budget])` where `seen` is `attachment_start_id` (key `userId:attachmentId`, limit 1)
  and `budget` is `attachment_start_per_user` (key `userId`, limit 60), both in the 15-minute
  window. `take` answers the first full check in order, and counts nothing when one is full:
  - `null`: a new id. One hit on each; the id is now "seen" for the window
  - `attachment_start_id`: this person already started this id in the window: a **retry**. The
    budget is not spent and not checked. One more `take` on `attachment_start_retry` (key
    `userId:attachmentId`, `ATTACHMENT_RETRIES_PER_ID` = 10 in the window); full: 429
  - `attachment_start_per_user`: a new id with the budget spent: 429. The id is not marked seen,
    so calling again with it is still a new id (no way round the budget)
- An id seen in the window counts as a retry even when its first call failed after the limit
  (wrong type, not found, taken by someone else): bounded by the per-id cap and the broad cap
  (B178). After the window a retry counts as a new id again
- **Retry-After**: every 429 `rate_limited` from this route carries `Retry-After: <seconds>`,
  the whole seconds (rounded up, at least 1) until the full check's window ends, by the database
  clock. `429 too_many_pending_files` carries none (waiting doesn't help; finish files first)
- A refused call still never reaches `files.start_upload` or Storage. Logs: the limit name only
  (`attachment_start_per_user` or `attachment_start_retry`), never the file id or key

## The port (`apps/api/src/platform/rate-limit.ts`)

- `RateLimits.take(checks)` answers `null` or `{ name, waitMs }`: the first full check's name and
  the ms until its window ends. `limiter(...).hit` keeps its boolean answer (other routes unchanged)
- Memory store: `waitMs = endsAt - now`. Postgres store: the new function below
- `platform/http/rate-cap.ts` reads `.name` (no header there; see Out of scope)
- `AppError` gets optional `retryAfterSeconds`; `rateLimited(limit, retryAfterSeconds?)`; the error
  handler (`platform/http/errors.ts`) sets the `Retry-After` header when it is set

## Data (migration `20261215212000_rate_limit_wait.sql`, additive)

- New `platform.take_rate_limits_wait(names text[], key_hmacs text[], caps integer[],
window_ms integer[]) returns table (full_at integer, wait_ms integer)`: the body of
  `take_rate_limits` (same checks, 22023 errors, lock order, counting), plus `wait_ms` = ms left
  in the full row's window (rounded up, 0 when nothing is full). `security definer`,
  `search_path = ''`, execute for `jovi_api` only; listed in `business_isolation.sql`
- `platform.take_rate_limits` (B178) becomes `create or replace`, same arguments and `integer`
  answer, returning `full_at` of the new function: one body, and instances still on the old code
  keep working while a deploy rolls. Dropping it is a later chore once no code calls it
- No table change

## Limits (`apps/api/src/modules/files/application/limits.ts`)

| Constant                    | Value | Why                                                                   |
| --------------------------- | ----- | --------------------------------------------------------------------- |
| `ATTACHMENT_RETRIES_PER_ID` | 10    | Outbox rounds for one file in 15 minutes; caps free retries of one id |

Worst case per person in 15 minutes: 60 new ids x (1 + 10 retries) = 660 start calls, still
under the broad cap (300 a minute) and the pending cap (50) is the hard net in the database.

## Routes

No new route. `startAttachmentUpload`'s 429 `rate_limited` `when` text says retries of one id
are counted apart and the answer carries `Retry-After`; `apps/api/openapi.yaml` regenerated.

## Decisions

- No new product rule: source is backlog B223 (B202 review) and B202's and B178's shapes.
  Numbers are technical defaults in constants
- Retry detected by the limiter store, not the database, so a refused call stays database-free
  (B202 rule). One `take` decides new vs retry, so there is no race between two instances
- B202's start-rate route tests sent the same id 60 times; under this rule they send 60 new ids
  (same acceptance words, setup changes only)

## Touches

`apps/api/src/modules/files` (routes, limits), `apps/api/src/platform/rate-limit.ts`,
`apps/api/src/platform/errors.ts`, `apps/api/src/platform/http` (errors, rate-cap),
`packages/shared/src/contract/files.ts`, `apps/api/openapi.yaml`, `supabase/migrations` (new),
`supabase/tests/rate_limits.sql`, `supabase/tests/business_isolation.sql`. Tables: none changed
(new function on `platform.rate_limit_counters`).

## Out of scope

- `Retry-After` on other 429s (broad cap, join, web session, address, measure): one line each once
  this lands; a follow-up row
- The phone reading `Retry-After` (the outbox waits for its next round, B171)
- Dropping the old `platform.take_rate_limits` (later chore)
- Changing the 60 per 15 minutes number, or the pending cap

## Open question for Edan (not blocking)

- Are 10 free retries of one file in 15 minutes right? One constant.
