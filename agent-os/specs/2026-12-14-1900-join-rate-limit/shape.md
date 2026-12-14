# Shape: Rate limit invite join (B52)

## Scope

`POST /v1/invites/join` (B08) answers `not_found` for a wrong token or phone. The B08 security
review asked for a limit per person and per address, so nobody can guess tokens or hammer the
route. Invite tokens are 256-bit random, so guessing is not realistic; this is the second layer.

## Design (autopilot, small and reversible)

- **Two limits, both must pass**: per signed-in user (`JOIN_TRIES_PER_USER` = 10) and per client
  IP (`JOIN_TRIES_PER_IP` = 30, higher because a shop's techs share one network), each in a window
  of 15 minutes (`JOIN_WINDOW_MINUTES`). Every call counts, success or not. The user check goes
  first only if the IP passed, so a blocked address never spends a person's tries
- **Answer**: 429 `rate_limited` (the existing error kind), added to `joinInvite`'s contract
  errors. Message: "Too many tries. Try again in a few minutes". No other route changes
- **Fixed window, in memory, per API instance**: `platform/rate-limit.ts`, a small reusable
  limiter (key -> count in window) with an injectable clock. Old windows are dropped as new keys
  come in, so memory stays small. With N Cloud Run instances the real limit is up to N times
  higher. That is fine for a hygiene limit on an unguessable token. B42 decides a shared store
  (database) for the SMS limits; this limiter can move there then
- **Client IP**: `clientIp(c)` in `platform/http`: the last `X-Forwarded-For` entry (Cloud Run's
  front end appends the real peer; earlier entries can be forged by the caller), else the socket
  address, else `unknown`. If a load balancer is put in front later, this must skip its hop
  (B42 owns "real client IP" for all routes)
- **Constants** live in the identity module (API-only rules, not shared with the app)
- **No known address** (no header, no socket): only the per-user limit applies, so one shared key cannot lock everyone out. The IP limit runs after sign-in (the route is `signed_in`); a limit before auth is B42's
- **Logs**: a refused call is logged at `warn` with the limit name, never the IP or token

## Out of scope

- A shared store for limits across instances, limits on other routes, SMS code limits (B42),
  `Retry-After` header, per-business limits

## Open question for Edan

- Are 10 tries per person and 30 per address in 15 minutes the right numbers? Built as constants
  so it is one line to change.
