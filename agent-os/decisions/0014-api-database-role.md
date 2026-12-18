# 0014 The API talks to Postgres as jovi_api, acting as the caller

Status: proposed (autopilot, B07; Edan confirms at promotion)
Date: 2026-12-13

## Context

B07 is the first route that writes to the database. Product spec 8.6 says the API uses a limited
DB user, not the service role key, and RLS is the last net. The audit log and `platform.can()`
need to know who acts (`auth.uid()`), and the token's claims must never decide RLS (ADR 0010).

## Decision

- The API connects as role `jovi_api` (`DATABASE_URL`, through the Supabase transaction pooler,
  driver `postgres` with `prepare: false`). The migration creates it `nologin`; infra gives it a
  login and password per hosted database
- Every call runs in one transaction that first does `set local role jovi_api` (so a local
  superuser url still runs with prod's grants), clears the legacy `request.jwt.claim.sub`, and sets `request.jwt.claims` to `{sub: userId,
  role: "authenticated"}` (`platform/db.ts`, `asCaller`). So `auth.uid()`, the audit trigger and
  `platform.can()` see the person
- Writes go through `security definer` functions granted only to `jovi_api`; `authenticated` and
  `anon` can't run them (the B05 suite checks every definer function). Each function checks the
  action itself with `platform.can()` in the record's business
- Adapters get a narrow `Query` (SQL text + params), not the driver, so fakes are easy and SQL is
  never built from input
- No `DATABASE_URL`: every call that needs the database answers 503 (deny by default)

## Consequences

The database decides permissions twice (API gate, then the function), and a leaked `jovi_api`
password can only run the granted functions as some user id it names: keep it in Secret Manager
and rotate it. Reads for the app still go through RLS as `authenticated`. TS adapters are tested
with a fake `Query`; SQL behavior is tested with pgTAP. Routes against the real database run with
`pnpm test:db` (B49): a throwaway login role that is a member of `jovi_api` only, so tests get prod's grants. Gotcha: a JS string bound to a `jsonb` param is read as one JSON string; send `$n::text::jsonb`.
Since B175 the API connects through the transaction pooler (6543, `prepare: false`), pool size
`DB_MAX_CONNECTIONS`, and vendor ports refuse a call inside `asCaller`/`asSystem`
(`VendorCallInTransaction`): a network wait would hold a pooled connection.
