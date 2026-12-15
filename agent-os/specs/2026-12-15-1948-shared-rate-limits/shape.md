# Shape: Shared rate limits (B178)

## Scope

Today `platform/rate-limit.ts` counts in each API instance's memory, so N Cloud Run instances
allow up to N times every limit (B52 join, web sessions, address lookups, attachment starts,
dispatch measures). `scale-1000.md` (B178): "limits hold when Cloud Run runs more than one
instance; one runaway client can't hurt others". Product spec 8.6: per-user rate limits (dev
security) and limits per IP on login. This slice:

1. **One shared store**: every per-route limit counts in Postgres, shared by all instances.
   Same names, numbers and windows as today (no limit changes)
2. **A broad cap on every route**: per signed-in user and per client address, from config

SMS code limits (B42) already live in Postgres with their own tables and stay as they are.

## The port (`apps/api/src/platform/rate-limit.ts`)

- `RateLimits.take(checks)`: `checks` is 1 to 4 of `{ name, key, limit, windowMs }`. Answers
  `null` when every check has room, and then counts one hit on each; else the `name` of the first
  full check, and counts nothing (so a refused address never spends a person's tries, as B52)
- `limiter(rateLimits, { name, limit, windowMs })` -> `{ hit(key): Promise<boolean> }`: the one-check
  form the routes use
- Window: fixed, starts at the key's first hit (as the in-memory limiter). After `windowMs` the
  key starts again at zero
- Two stores, one test suite run on both: `createMemoryRateLimits({ now })` (tests, and local
  with no `DATABASE_URL`) and `createPostgresRateLimits({ db, hmacSecret })`
- Postgres store: one `db.asSystem` call per `take`, to `platform.take_rate_limits`. Keys are sent
  only as HMAC-SHA256 with `LIMITS_HMAC_SECRET` (B42's secret), so no user id or address is
  stored. The database clock decides windows (instance clocks differ)
- Wiring: `AppDeps.rateLimits`; not set: the memory store. `server.ts` passes the Postgres store
  whenever `DATABASE_URL` is set. `configSummary` logs `rateLimits: "postgres" | "memory"`
- Modules get the store through their deps (identity, jobs, files, dispatch); routes build their
  `limiter(...)` from it. The `RateLimiter` sync interface and `isFull` go away

## Broad cap (`platform/http/rate-cap.ts`, middleware)

- `/v1/*`, after `auth`: one `take` with `api_per_user` (key: user id) and `api_per_ip` (key:
  `addressForLimits(clientIp(...))`), window 60 s. Order: IP first, so a refused address spends
  no user hits. Requests with a bad or no token are refused by `auth` first and are not counted
- `/auth/*` (public login routes), after `limitBody`: `api_per_ip` only, the same counter
- Address `unknown` (no trusted `X-Forwarded-For`): no IP check, the user check still runs (B52
  rule: many callers would share one key). `/health`, `/docs`, `/openapi.json`: never capped
- Refused: 429 `rate_limited` ("Too many tries. Try again in a few minutes"), log `warn` with
  the limit name only (no address). The phone's outbox already retries `rate_limited` later
- **Store error**: the broad cap fails open (logs `warn` `rate_cap_unavailable`, the request goes
  on; the route's own work then meets the same database). Per-route limits fail closed (the error
  goes on like any database error)
- Contract: `errorsOf` (`packages/shared/src/contract/openapi.ts`) adds 429 `rate_limited` to
  every `/v1` and `/auth` route (not `/health`), once even where a route already lists it.
  `apps/api/openapi.yaml` regenerated

## Numbers (config, 12-factor; autopilot defaults, recorded here)

| Env var                      | Default | Range      | Why                                                                                                                        |
| ---------------------------- | ------- | ---------- | -------------------------------------------------------------------------------------------------------------------------- |
| `RATE_LIMIT_USER_PER_MINUTE` | 300     | 1 - 100000 | A normal user calls about every 20 s (scale-1000.md); 300/min (5/s) leaves room for an offline outbox flushing after a day |
| `RATE_LIMIT_IP_PER_MINUTE`   | 1200    | 1 - 100000 | One shop's NAT holds an owner, techs and the web app; 4x the user cap                                                      |

- Optional, checked at startup by the API schema (`platform/config.ts`), named in
  `.env.example` with the defaults, and in Terraform `infra/terraform/stack` (`var.api`,
  optional with the same defaults, a validation for the range). Window is a constant (60 s)
- Load test (`scripts/load/local-stack.sh`): all 1,000 seeded users come from one address, so it
  sets `RATE_LIMIT_IP_PER_MINUTE=100000` (else the test measures the cap, not the API)
- Per-route limits stay constants in their modules (abuse guards, not tuning; `global/config.md`)

## Data (one migration `20261215195000_shared_rate_limits.sql`, schema `platform`)

- `platform.rate_limit_counters`: `name text`, `key_hmac text` (64 hex), `started_at timestamptz`,
  `ends_at timestamptz`, `hits integer` (>= 1); primary key `(name, key_hmac)`; index on
  `ends_at`. **Unlogged**: short-lived counters, so no WAL per request; a crash only resets them
- Global on purpose (no `business_id`, like `identity.sms_codes`): a limit is per person or
  address across businesses. RLS on, no policy, no table grant. Added to the exceptions list in
  `standards/database/rls.md`. Mutable counters with no `deleted_at`, not business records (no
  audit trigger)
- `platform.take_rate_limits(names text[], key_hmacs text[], caps integer[], window_ms integer[])
returns integer`: `security definer`, `search_path = ''`, execute for `jovi_api` only. Checks
  the arrays (same length 1 to 4, name `^[a-z_]{1,40}$`, key 64 hex, cap >= 1, window 1 s to 1
  day; else raises 22023). Inserts missing rows, locks the rows in name and key order (`for
update`, no deadlock), resets ended windows, then answers the 1-based index of the first full
  check (counting nothing), or 0 after adding one hit to each. Listed in `business_isolation.sql`
- pg_cron job `delete-old-rate-limits` every 10 minutes: `platform.delete_old_rate_limits()`
  deletes rows whose `ends_at` passed (owner only, granted to no one), like B68's cleanup

## Touches

`apps/api/src/platform/rate-limit.ts`, `apps/api/src/platform/http` (new `rate-cap.ts`),
`apps/api/src/platform/config.ts`, `apps/api/src/app.ts`, `apps/api/src/server.ts`,
`apps/api/src/modules/identity` (invites, web sessions routes), `apps/api/src/modules/jobs`
(addresses, jobs, job edit routes), `apps/api/src/modules/files` (files routes),
`apps/api/src/modules/dispatch` (dispatch routes), `packages/shared/src/contract/openapi.ts`,
`apps/api/openapi.yaml`, `supabase/migrations` (new), `supabase/tests/rate_limits.sql`,
`supabase/tests/business_isolation.sql`, `infra/terraform/stack`, `.env.example`,
`scripts/load/local-stack.sh`, `agent-os/standards/database/rls.md`, `supabase/AGENTS.md`.
Tables: `platform.rate_limit_counters` (new)

## Costs

One extra short transaction per `/v1` and `/auth` request (one function call on an unlogged
table). B180's load test shows its cost; at 75 requests/s it is 75 small writes/s. No new service
or monthly cost.

## Out of scope

- `Retry-After` header, CAPTCHA (V1, as B42)
- Changing any per-route number, or moving the SMS code limits (B42) to this store
- Caps per business or per plan (plans are data, B86)
- Clearing a person's counter by hand from the app (rows end within the window)
