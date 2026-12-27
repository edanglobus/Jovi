# Acceptance: a lost database connection answers 503 (B844)

Each line becomes one test with the same words. Lines marked (guard) hold today.

## The rule (`platform/db.ts`)

- [ ] Given each lost code of `shape.md`, when the mapper sees it, then it gives 503 `internal_error` with the raw error as the cause
- [ ] Given a statement timeout or a lock timeout, then it is still 503 `database_busy` (guard)
- [ ] Given a taken value (23505), `ENOTFOUND` or an error with no code, then the same error comes back (guard)
- [ ] Given the fake database loses the connection, in `asCaller` or `asSystem`, then the caller gets the mapped 503, like the real one
- [ ] Given a real database that ends the connection in the middle of the work, then the call gives 503 `internal_error`, and the next call works
- [ ] Given a port where no database listens, when a call is made, then it gives 503 `internal_error`
- [ ] Given the pool's options, then a connection waits at most 10 seconds

## Every route

- [ ] Given a lost connection, when a `/v1` read, a `/v1` write and an `/auth` route are called, then each is 503 with the usual body and `requestId`
- [ ] Given a lost connection whose message holds a host and a port, then the answer holds neither, nor the driver's code
- [ ] Given a lost connection, then one error line has the driver's code and the route, and the error tracker gets it once
- [ ] Given an idempotent write whose connection is lost, then the API runs it once, not again by itself
- [ ] Given an idempotent write that was saved but its answer lost, when it is sent again with the same key, then nothing runs twice (guard)
- [ ] Given the database can't be reached, when an admin route is called, then it is 503 and the handler does not run (guard)

## Pages with no login

- [ ] Given a lost connection, when the unsubscribe or the receipt page is opened, then it answers its 503 page, and the error is logged and reported once, without the token
- [ ] Given a lost connection, when Unsubscribe is pressed, then the page says "We can't tell if this was saved. Open the link and try again."

## Contract

- [ ] Given the document, then every `/v1` and `/auth` route lists 503 `internal_error`, whose words say a write may be saved and to send the same `Idempotency-Key`; `/health` does not

## Out of scope

- App changes. The phone marks a saved close "not sent" on `database_busy`; judging by status, not code, is its own item
- Permissions and money: no rule changes
