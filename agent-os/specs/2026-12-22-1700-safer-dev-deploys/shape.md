# Shape: Safer deploys and a real test on dev (B382, B383)

Edan asked for stronger testing on dev (2026-12-22). Before: a push to `develop` started the
migrations and the deploy side by side, the new version got all traffic at once, and only
`/health`, `/` and `/config.json` were checked. Nothing logged in, nothing rolled back.

One chain in `deploy.yml`, each step only after the one before it passed:

1. `image`: find or build the image (no change)
2. `migrate-dev`: `db-migrate.yml`, now a reusable workflow. It still runs by hand. On every deploy
   to dev: the push does nothing when no migration is new. Skipped on a rollback (an older commit
   does not know the newer migrations)
3. `deploy-env.yml`: deploy the new version with **no traffic**, under the tag `next`, which has
   its own url
4. `scripts/deploy-smoke.mjs` against that url. In dev it also logs in as a test owner, lists
   jobs, creates one and cancels it
5. Only then send all traffic to the new version, and check `/health` on the real url

If step 4 fails, the old version keeps serving. That is the rollback; nobody has to act.

- **Old code meets the new database** between steps 2 and 5, and stays there when step 4 fails. So
  a migration must work with the version already running: expand, migrate, then contract in a
  later release (`standards/database/migrations.md`)
- **Test data**: the test owner has its own business, "Deploy check", made on the first run.
  Each run leaves one canceled job there. The phone is a fake 555 number, no email, so nobody is
  ever messaged
- **Settings** (GitHub environment `dev`): secret `SMOKE_PASSWORD`, variable `SMOKE_EMAIL`. Not set:
  a warning, and the login part is skipped, so deploys don't stop before Edan adds them
- **Never in prod**: the script refuses to log in there. Prod gets steps 3 to 5 with the basic checks
- `develop` keeps one path for migrations: when `DEPLOY_ENABLED` is off, run Database migrate by hand
