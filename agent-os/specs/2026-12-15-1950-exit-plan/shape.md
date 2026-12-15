# Shape: Exit plan, migrations on plain Postgres (B181)

Source: `agent-os/product/scale-1000.md` (B181: "we can leave Supabase for plain Postgres if price
or limits force it"), backlog row B181, `reference/infrastructure.md` (Supabase project per
environment), ADR 0018 (pg_cron). No API route, no table, no app change.

## Today

CI job `db` already applies every migration to the runner's Postgres, after
`scripts/db/supabase-stub.sql` (roles, `auth`, `cron`, `storage`). Nothing says which Supabase
parts the migrations lean on, and nothing stops a migration from quietly using a new one (for
example `auth.mfa_factors`, `vault.secrets` or `pg_net`). Then the day we move, the list is a guess.

## What this adds

1. **The short list**, `scripts/db/supabase-only.json`: the Supabase-only parts our migrations
   use, grouped by part. Today (taken from `supabase/migrations`):
   - `auth`: `auth.uid`, `auth.jwt`, `auth.users`, `auth.identities`, `auth.sessions`,
     `auth.refresh_tokens`
   - `storage`: `storage.buckets`, `storage.objects`
   - `pg_cron`: `extension pg_cron`, `cron.schedule`
   - `realtime`: `publication supabase_realtime`
   - `roles`: `anon`, `authenticated`, `service_role`, `supabase_auth_admin`
2. **The check**, `scripts/exit-plan.mjs` (pure functions plus a small runner, like
   `scripts/db-smoke.mjs`). It reads every migration, drops `--` and `/* */` comments, and finds
   Supabase-only references:
   - a name qualified by a Supabase schema: `auth`, `storage`, `cron`, `realtime`, `vault`,
     `pgsodium`, `net`, `graphql`, `graphql_public`, `supabase_functions`, `extensions`
   - a Supabase role, as a whole word: `anon`, `authenticated`, `service_role`, `authenticator`,
     `dashboard_user`, or any `supabase_*` name that is not a schema or publication above
   - `create extension <name>` (any name; a Postgres contrib one is listed under part `postgres`)
   - the publication `supabase_realtime`
     It fails, naming the reference and the first migration file that uses it, when a reference is
     not on the list. It also fails when a list entry is used by no migration (the list stays
     short and true), when a list entry is not made by `scripts/db/supabase-stub.sql` (plain
     Postgres must have it before the migrations run; extensions and the publication are made by
     the migrations themselves and are exempt), and when a part has no line in the move checklist.
     Output: names and file names only, `ok` or `::error::` lines; exit code not zero on a failure
3. **Plain Postgres apply**, `scripts/exit-plan.sh`: a throwaway database on a stock Postgres
   (no pgTAP, no Supabase image), the stub with `jovi.skip_pgtap=on` (as `restore.sh` does), every
   migration in order with `ON_ERROR_STOP`, printing the file that failed. Then drops the database
4. **CI job `exit-plan`** in `ci.yml`: service container `postgres:17` (Supabase's major, same as
   `restore-test.yml`), `contents: read`, no secret. Runs `scripts/exit-plan.sh`, then
   `node scripts/exit-plan.mjs`. The unit tests also run in `pnpm test:scripts` (so
   `pnpm verify` catches a new part before CI)
5. **Move checklist** in `infra/README.md`, section "Leaving Supabase (exit plan)": one line per
   part on the list, saying what has to be replaced or copied when moving (auth: phone code login
   and the users, identities and sessions tables, `auth.uid()`/`auth.jwt()` reading our own
   token; storage: the four buckets, files and their access checks; pg_cron: the timer jobs of
   ADR 0018; realtime: the board change feed; roles: create the roles and grants), plus how to
   run the check, and that a new part means a new list entry and a new checklist line in the same
   PR. Options only: which replacement to use is decided when a move is on the table

## Not now

- Actually moving, or choosing what replaces each part (Edan decides if price or limits force a
  move, `scale-1000.md`)
- A dump of real data into plain Postgres (the restore test, B183, already proves dev's data loads
  with the same stub)
- Checking API code for Supabase-only calls (the API reaches Supabase Auth and Storage through
  ports in `apps/api/src/integrations`, each with a fake; listed in the checklist, not scanned)
