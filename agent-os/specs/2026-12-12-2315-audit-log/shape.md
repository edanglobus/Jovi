# Shape: Audit log (B06)

## Scope

The append-only audit log every later module writes to (product-spec 8.4 `audit_log`, 8.6, 10):

- Schema `audit`, table `audit.log`: who, what, when, before and after, plus device
- Postgres trigger `audit.capture_change()` on every business table (standard
  `database/audit-and-delete`), attached now to the identity tables that hold a business
- SQL function `audit.record(...)` for actions that are not a row change (export, import,
  new device login), callable only by the service role
- API port `AuditLog` with `record(entry)` and an in-memory fake in `apps/api/src/platform/audit.ts`

## Decisions

- Append-only, even for the owner and the service role (8.6, 10): no update, delete or truncate
  grants, and a trigger that refuses them for every role, the table owner included
- No role reads the log through the API or app yet. Who sees the Activity screen is decided with
  that screen. RLS is on with no policy, so `authenticated` and `anon` get nothing
- The trigger stores whole rows as `jsonb` (before on update and delete, after on insert and
  update). Who = `platform.current_user_id()`, null when no one is signed in (a system job)
- `business_id` of a `identity.businesses` row is its own `id`
- A test lists every table with a `business_id` column and fails when one has no audit trigger,
  so later modules can't forget it
- `record()` takes the actor explicitly: the API knows the caller even when no token is set on the
  DB session
- Action names are lower case dotted words, e.g. `identity.memberships.update`, `export.run`
