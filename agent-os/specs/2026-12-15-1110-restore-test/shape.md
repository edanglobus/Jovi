# Shape: Monthly restore test (B183)

Source: `agent-os/product/reference/infrastructure.md#backups` layer 6 ("Monthly automated restore
test in GitHub Actions into a temporary Postgres"), `agent-os/product/scale-1000.md` (B182, B183:
"we know restore works"). A backup nobody restored is a guess.

## What runs

New workflow `.github/workflows/restore-test.yml`, three jobs:

- **start** (`schedule`, first day of the month, 06:17 UTC): scheduled runs always use the
  default branch `main`, but the `dev` environment only gives its secrets to `develop`
  (`infra/README.md`). So this job only starts the workflow on `develop` with
  `workflow_dispatch` (`GITHUB_TOKEN`, `permissions: actions: write`; GitHub does create a run for
  a dispatch made with `GITHUB_TOKEN`). No secret, no repo setting change. The schedule fires only
  once the file reaches `main`; until then run it by hand on `develop`
- **restore** (`workflow_dispatch`, only on `develop`, environment `dev`, one run at a time):
  1. Dump: until B182 lands, a fresh dump of dev from `secrets.DATABASE_URL` (owner url, already
     there for `db-migrate.yml`). Read-only: the job never writes to dev. After B182 this step
     downloads the newest dump from the backup bucket instead; the rest stays the same
  2. Restore into a temporary Postgres on the runner, same major version as the source (Docker
     `postgres:<major>` service; the dump client is that major too, checked first)
  3. Check the restored copy against the manifest (below) and print one `ok`/`fail` line per check
  4. Delete the dump. It holds personal data: never an artifact, never cached, never in logs
- **self-test** (`pull_request` and `push` to `develop` when `scripts/restore/**`,
  `scripts/restore-check*` or the workflow change): runs `pnpm test:restore` on the runner's
  Postgres with seeded data. No secret. This is how CI proves the scripts work without touching
  dev, and it keeps `ci.yml` untouched (B176 #264 holds it)

Fails loud: any failed check exits non-zero, so the run is red and GitHub mails the person who
owns the workflow. The failing check's name is the first `::error::` line.

## Pieces (testable locally)

- `scripts/restore/dump.sh <out dir>`: source from `PG*` env vars (the url never goes in argv).
  Writes the dump (our schemas, `supabase_migrations`, and the stub-shaped columns of
  `auth.users`, enough for foreign keys) and `manifest.json`. The manifest is taken before and
  after the dump; if they differ, the source changed while dumping and the run fails with
  "source changed, run again" (the ledger is append-only, so a quiet dev makes this rare)
- `scripts/restore/restore.sh <dump dir> <db name>`: makes a fresh database, loads
  `scripts/db/supabase-stub.sql` (Supabase roles, `auth`, `cron`), then the dump, stopping on the
  first error. Owners and grants of hosted-only roles are not restored
- `scripts/restore-check.mjs`: pure functions plus a runner, like `scripts/db-smoke.mjs`.
  `manifest` mode reads a database; `check` mode compares a restored database to a manifest.
  It holds the SQL for:
  - **migrations**: every file in `supabase/migrations` is in
    `supabase_migrations.schema_migrations` of the restored copy, and the copy has the same
    versions as the manifest
  - **row counts**: every table in a schema our migrations create (`createdSchemas` from
    `db-smoke.mjs`, reused, not copied) has the same row count as the manifest; a table missing
    on either side fails
  - **ledger sums**: per business, the count and sum of `ledger.entries.cents` equal the manifest;
    in the copy, each `ledger.settlements.amount_cents` equals the sum of its entries and
    `entry_count` their number
  - **output**: names and numbers only (table names, counts, sums, business ids). Never a row
    value, url or password
- `scripts/restore/seed.sql`: two businesses, users, jobs, ledger entries and a settlement, for
  the tests
- `scripts/restore/restore.db.test.mjs`, run by `pnpm test:restore` (not part of `pnpm verify`,
  like `test:db`): seeds a source database on a local Postgres, dumps, restores, checks; then
  breaks the copy and expects the named failure

## Not now

- Reading dumps from the backup bucket (B182; GCP project not made yet)
- Quarterly manual full restore with timing, Storage files (photos) restore
- Staging and prod (those projects don't exist yet)
- Alerts beyond GitHub's failed-run mail (no paid service, scale-1000.md)
