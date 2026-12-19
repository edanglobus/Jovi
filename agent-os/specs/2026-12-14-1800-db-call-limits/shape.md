# Shape: DB call limits and clashes (B51)

Source: PR 40 AI review (backlog B51).

- **Limits**: `asCaller` sets `statement_timeout` (10 s) and `lock_timeout` (3 s) with
  `set_config(..., true)` in the same call that sets the caller, so they end with the transaction
  and never leak through the pooler. Constants in `platform/db.ts`, same in every environment (like
  the B48 cap), not env config. `createPostgresDb` takes them as an option so a test can use tiny ones
- **Why**: a stuck query or a lock wait must not hold one of the 5 pool connections for ever.
  Advisory locks (create_business, invites) count as locks, so a long wait answers 503, retry-safe
- **Errors**: Postgres `57014` (query_canceled, the statement timeout) and `55P03`
  (lock_not_available) become 503 `database_busy` ("Try again in a moment"); never the database's text
- **Phone clash**: `identity.create_business` answers outcome `phone_taken` when the verified phone
  already belongs to another live `identity.users` row (checked first, and the insert also catches
  `unique_violation` for two at once). The API answers 409 `phone_taken`. New migration, same function
- **No product decision needed**: 409 follows the existing business errors; the app text is a later screen job
