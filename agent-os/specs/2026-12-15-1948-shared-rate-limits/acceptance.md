# Acceptance: Shared rate limits (B178)

Sources: `reference/product-spec.md` 8.6 (per-user rate limits; login limits per IP),
`product/scale-1000.md` (B178: limits hold across instances, one runaway client can't hurt
others), B52 and B42 specs (address rules). Numbers: `shape.md` (config, autopilot defaults).
Vitest for the API (the store suite runs on the memory and the Postgres store), pgTAP for the
table. Each line is one test with the same words.

## Store

- [x] Given a limit of 3 in a window, when a key takes 3 times, then the 4th is refused and a different key still has room
- [x] Given a refused key, when its window has passed, then it has room again
- [x] Given two checks in one take where the second is full, when it is taken, then it answers the second check's name and the first check's hits are not spent
- [x] Given two checks with room, when they are taken together, then both count one hit
- [x] Given two API instances on one database, when each takes the same key, then they share one count (the 4th take across both is refused)
- [x] Given 20 takes at once on a key with 10 left, when they run, then exactly 10 are allowed
- [x] Given the Postgres store, when a key is taken, then the table holds only its HMAC, never the user id or address
- [x] Given counter rows whose window ended, when the cleanup runs, then they are deleted and live rows stay

## Broad cap

- [x] Given a signed-in user who used `RATE_LIMIT_USER_PER_MINUTE` calls in a minute, when they call any `/v1` route, then 429 `rate_limited` and the handler does not run; after the minute it works
- [x] Given one user refused, when another user calls from another address, then it works
- [x] Given `RATE_LIMIT_IP_PER_MINUTE` calls from one address by different users, when another user calls from it, then 429 `rate_limited`; from another address it works
- [x] Given a refused address, when a user calls from it, then the user's own hits are not spent
- [x] Given an address that is `unknown`, when many users call, then none is refused by address but each user is still capped
- [x] Given `RATE_LIMIT_IP_PER_MINUTE` calls to `/auth/*` routes from one address, when one more comes, then 429 `rate_limited`
- [x] Given many calls, when `/health` is called, then it is never capped
- [x] Given a call with no token, when it reaches `/v1`, then 401 and no hit is counted
- [x] Given a refused call, when it is logged, then the log has the limit name and no address or token
- [x] Given the store throws, when a `/v1` route is called, then the broad cap lets it through and logs `warn` `rate_cap_unavailable`
- [x] Given the contract, when any `/v1` or `/auth` route's errors are read, then 429 `rate_limited` is listed exactly once; `/health` does not list it

## Per-route limits move to the shared store

- [x] Given the join limits (10 per user, 30 per address, 15 minutes), when they run on the shared store, then the B52 route tests pass unchanged
- [x] Given the web session limit (30 per address in 10 minutes), when it runs on the shared store, then its route tests pass unchanged
- [x] Given the address lookup limit (60 per user per minute, shared by lookups, job create and job edit), when it runs on the shared store, then its route tests pass unchanged
- [x] Given the attachment start limit (60 per user in 15 minutes), when it runs on the shared store, then its route tests pass unchanged
- [x] Given the measure limit (10 per user and job per hour), when it runs on the shared store, then its route tests pass unchanged
- [x] Given a per-route limit whose store throws, when the route is called, then the call fails and the action does not run (fail closed)

## Config

- [x] Given env without `RATE_LIMIT_USER_PER_MINUTE` and `RATE_LIMIT_IP_PER_MINUTE`, when config loads, then they are 300 and 1200
- [x] Given either set to 0, a fraction, above 100000 or not a number, when config loads, then it fails and names the variable, never its value
- [x] Given `.env.example` and Terraform, when compared with the API schema, then both names are in them
- [x] Given `DATABASE_URL` set, when the server starts, then the app uses the Postgres store and the startup log says `rateLimits: postgres`; not set, `memory`

## Permissions and data (pgTAP)

- [x] Given `anon`, `authenticated` or `jovi_api`, when they select, insert, update or delete `platform.rate_limit_counters`, then they are refused
- [x] Given the table, when RLS is checked, then RLS is on and there is no policy
- [x] Given `platform.take_rate_limits`, when `jovi_api` calls it, then it works; `anon` and `authenticated` cannot call it
- [x] Given arrays of different lengths, more than 4 checks, a bad name, a key that is not 64 hex, a cap below 1 or a window outside 1 s to 1 day, when `take_rate_limits` is called, then it raises 22023 and counts nothing
- [x] Given a counter whose window ended, when it is taken again, then it starts again at one hit
- [x] Given `platform.delete_old_rate_limits`, when anyone but the owner calls it, then it is refused; the cron job `delete-old-rate-limits` is scheduled

## Out of scope

- See `shape.md` (Retry-After, CAPTCHA, new per-route numbers, SMS code limits, caps per plan)
