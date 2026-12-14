# Acceptance: Rate limit invite join (B52)

Sources: B08 security review (backlog B52), `reference/v0-acceptance.md` Security. Vitest only.

## Limiter

- [x] Given a limit of 3 in a window, when a key hits 3 times, then the 4th is refused and a different key is still allowed
- [x] Given a refused key, when the window has passed, then it is allowed again
- [x] Given many keys over many windows, when old windows pass, then they are dropped (memory stays small)

## Route

- [x] Given a signed-in person, when they join 10 times in the window, then the 11th answers 429 `rate_limited` and the database is not called
- [x] Given one person refused, when another person joins from the same address, then it works
- [x] Given 30 calls from one address by different people, when another person joins from it, then 429; from another address it works
- [x] Given a refused address, when a person joins, then their own tries are not spent
- [x] Given a caller who sends their own `X-Forwarded-For` entries, when the last entry is the same, then they share one limit (the first entry cannot be forged to dodge it)
- [x] Given no known address, when many people join, then none is refused by address but one person is still limited
- [x] Given a refused call, when it is logged, then the log has the limit name and no IP, token or phone
- [x] Given the contract, when joinInvite's errors are read, then 429 `rate_limited` is listed and the other routes are unchanged

## Out of scope

- See `shape.md`
