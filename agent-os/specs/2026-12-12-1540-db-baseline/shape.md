# Shape: DB baseline (B03)

## Scope

The first database tables and the safety net every later table builds on:

- Schema `identity`: `businesses`, `users`, `memberships`, `roles`, `permissions`,
  `role_permissions` (product-spec 8.4 data model, 8.6 permissions)
- Schema `platform`: helpers that every module's RLS policies call: `current_user_id()`,
  `current_business_id()`, `has_permission(key)` and the `set_updated_at()` trigger
- A local test DB harness: `scripts/db-test.sh` applies all migrations to a fresh database and runs
  the pgTAP tests in `supabase/tests/`. CI runs it in a new `db` job

## Decisions

- Claims come from the token: `business_id` and `permissions` (product-spec 8.6: "permissions in
  JWT claims", RLS "matches business_id to the token claim"). How they get into the token is B04
- Deny by default: no `business_id` claim means no rows; `anon` gets no access at all
- The app never writes to the DB (8.5), so `authenticated` gets `select` only. Writes come from
  the API in later items through its limited role (B04)
- `users` is one person, not tied to a business (8.4), so it has no `business_id`. A user sees
  their own row; someone with `team.manage` also sees the users of their business
- `memberships`: a tech sees only their own; `team.manage` sees all of the business (8.6: only the
  owner manages techs and split percents). One membership per user per business; a user can
  have many businesses (8.4: "a tech can serve many")
- `permissions` is a global catalog seeded with the V0 actions of the 8.6 matrix. Roles per
  business and which permissions they hold are created at onboarding (B07)
- Phones are E.164 (F1, B02). Percents are whole numbers 0 to 100 (same as B01)
- The harness runs on a plain Postgres with pgTAP, so it works without Docker. A small stub
  (`scripts/db/supabase-stub.sql`) adds what Supabase already has: the `anon`, `authenticated`
  and `service_role` roles, `auth.users`, `auth.uid()`, `auth.jwt()`, the `extensions` schema.
  It copies Supabase's own definitions. Never applied to a real database
- Wrap the auth helpers in `select` inside policies so they run once (product-spec 8.4)

## Context

Source: `agent-os/product/reference/v0-acceptance.md` (Security and permissions),
`product-spec.md` 8.4, 8.5, 8.6. Standards: `standards/database/*`.
