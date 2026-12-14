# Shape: Connect to the Supabase dev project and migrate it from CI

Edan made the Supabase dev project by hand (ref `ckzgurctcvnydkqgppnw`, eu-west-1) and the
GitHub environment `dev` with secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_SECRET_KEY`,
`DATABASE_URL` and variables `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (2026-12-14).

- **Migrations**: new workflow `db-migrate.yml`. Runs on push to `develop` (migration, workflow or
  smoke script changed) and by hand (`workflow_dispatch`, environment `dev` only for now). The
  job runs in GitHub environment `dev`, one at a time per environment, and runs
  `supabase db push --remote=<DATABASE_URL> --yes` with a pinned CLI. In the `dev` GitHub
  environment `DATABASE_URL` is the owner (`postgres`) session pooler url, because migrations
  need the owner. The API's own runtime `DATABASE_URL` is the `jovi_api` url (ADR 0014), set
  in Secret Manager when the API is deployed. Same name, different role per place
- **Smoke check**: `scripts/db-smoke.mjs` after the push. Checks, each with a pass or fail line
  and never a value: every migration file is in the remote history, role `jovi_api` exists,
  every table in a schema our migrations create has RLS on, Auth answers with the publishable
  key, the JWKS (the API checks tokens with it) has keys, the secret key reaches the Auth admin
  api, and the keys are the right kind (`sb_publishable_` / `sb_secret_`, never swapped). The
  custom access token hook being off is a warning (set by hand in the dashboard for now)
- **No secret in logs**: the url goes to `psql` through `PG*` env vars, not argv; curl output is
  only the status code; errors name the check, never the value. GitHub also masks secrets
- **App key name**: Supabase now calls the public key "publishable". The app's
  `EXPO_PUBLIC_SUPABASE_ANON_KEY` becomes `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and the app
  config fails fast if a secret key (`sb_secret_`) is put there, because it would ship in the app
- **API**: already reads `SUPABASE_URL` and `DATABASE_URL`. It does not get the secret key: it
  checks tokens with the JWKS and writes as `jovi_api` (ADR 0014). The secret key is used only by
  the smoke check until a feature needs it
- **Supabase MCP**: `.mcp.json` pins `project_ref` to the dev ref, as `supabase/AGENTS.md` asked
- **Not now**: staging and prod migrations (wait for those projects and Terraform), deploying the
  API, the `jovi_api` login password (infra gives it one per hosted database)
