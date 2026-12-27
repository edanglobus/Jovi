# A lost database connection answers 503 (B844)

Today a lost connection leaves `platform/db.ts` as a raw driver error: every route answers 500, and the admin door
(#1029) maps it by itself. Now `mapDbError` decides once, for the real and the fake database.

## Which errors count

- **Lost**: the codes of `isConnectionLost` (refused, reset, closed, ended, destroyed, connect timeout, the server stopped or
  is starting: 57P01 to 57P03), and four more that mean "never connected": `EHOSTUNREACH`, `ENETUNREACH`, `EAI_AGAIN`, 53300 (too many connections)
- **Not lost**: 57014 and 55P03 (stay 503 `database_busy`), constraint errors, 42501, `ENOTFOUND` (a wrong
  DATABASE_URL is our bug) and any other error. They go on as today
- The driver waits 30 s to connect, and Cloud Run ends a request at 30 s, so nobody would see that 503. `connect_timeout: 10` in `postgresOptions`

## The answer

- 503, the usual body: `{ error: { code: "internal_error", message: "Something went wrong", requestId } }`.
  The raw error is the `cause`, so the handler logs and reports it as an error as today. The driver's message names the host: logs only
- **Why `internal_error` and not `database_unavailable`**: the apps switch on codes. For `internal_error` the web says a cancel, close, resend or
  payment may have worked, and the phone keeps a saved close or move for the next round. An unknown code loses those words, and the phone marks the
  saved close "not sent", also on phones already installed. `service_unavailable` would say "You're offline", which is not true
- `database_unavailable` stays only for an API with no DATABASE_URL
- No `Retry-After`: we don't know when it is back

## Writes

- Lost at the commit, a write may be saved. So the API never tries again by itself, and the contract never says "nothing was saved"
- With an `Idempotency-Key`: the key is claimed in the write's own transaction, so the same key again runs it once or answers the first result
- `mayHaveWorked` (`@jovi/shared`) goes by status: true for every 5xx, so 503 reads as 500 did. The client does not retry a write; the web
  retries failed reads whatever the status. No app change

## Who changes

- `platform/http/admin-door.ts`: its own catch goes, the shared rule answers
- `platform/http/public-page.ts`: `orDownPage` needs only the kind `unavailable`
- The unsubscribe and receipt pages answer every `unavailable` with a page and log nothing. A lost connection now takes that path, so both use
  `orDownPage` (logs and reports). After a press, unsubscribe must not say "Nothing changed."
- `contract/openapi.ts`: every `/v1` and `/auth` route lists 503 `internal_error`; `pnpm contract`
