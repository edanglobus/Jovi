# Acceptance: Monthly restore test (B183)

Each line becomes one test with the same words. Source: `reference/infrastructure.md#backups`
layer 6, `reference/product-spec.md` ("monthly automated restore test").

## Check (`scripts/restore-check.test.mjs`, no database)

- [ ] Given a restored copy equal to the manifest, when the check runs, then it passes and prints one ok line per check (migrations, row counts, ledger sums, settlements)
- [ ] Given a migration file missing from the restored history, when the check runs, then the migrations check fails and names the version
- [ ] Given a restored history that differs from the manifest's, when the check runs, then the migrations check fails and names the extra or missing versions
- [ ] Given a table whose restored row count differs from the manifest, when the check runs, then the row counts check fails and names the table with both counts
- [ ] Given a table in the manifest that is missing in the restored copy, or the other way round, when the check runs, then the row counts check fails and names the table
- [ ] Given a business whose restored ledger entry count or cents sum differs from the manifest, when the check runs, then the ledger check fails and names the business with both numbers
- [ ] Given a settlement whose amount_cents or entry_count differs from its entries, when the check runs, then the settlements check fails and names the settlement
- [ ] Given an empty database (zero businesses, zero entries) on both sides, when the check runs, then it passes; zero is a real count, not a skip
- [ ] Given a manifest taken before and after the dump that differ, when the dump step compares them, then it fails with "source changed, run again"
- [ ] Given any check fails or throws, when the output is read, then no url, password or row value appears in it, only names and numbers
- [ ] Given the check fails, when it exits, then the exit code is not zero and the first failed check is printed as a `::error::` line
- [ ] Given a database url, when it is turned into psql settings, then the settings come from `pgEnv` of `db-smoke.mjs` (reused) and the url is never in argv
- [ ] Given a database password shorter than 8 characters, when a read error is printed, then ordinary words are not blanked out
- [ ] Given psql fails while the manifest is read, when manifest mode ends, then it exits 1 with one redacted `::error::` line and no stack

## Scripts (`scripts/restore-check.test.mjs`, fake psql, no database)

- [ ] Given a DATABASE_URL that is not a url, when dump.sh starts, then it stops before any connection with a fixed message that does not print the value
- [ ] Given a source whose sessions are not read-only (a pooler that drops PGOPTIONS), when dump.sh connects, then it fails before dumping
- [ ] Given a restore error whose first line quotes a row value in double or single quotes, when restore.sh prints it, then the quoted values are blanked and only ERROR lines are shown

## Restore end to end (`scripts/restore/restore.db.test.mjs`, local Postgres)

- [ ] Given a source database with every migration and the seed, when it is dumped, restored into a new database and checked, then every check passes
- [ ] Given that restored copy with one ledger entry removed, when it is checked, then the ledger check fails for that business
- [ ] Given that restored copy with one migration row removed, when it is checked, then the migrations check fails and names it
- [ ] Given the restore, when it loads the Supabase stub, then it does not install pgTAP (a plain postgres image has none)
- [ ] Given no reachable Postgres, when `pnpm test:restore` runs, then it fails with a message naming the PG settings; nothing is skipped
- [ ] Given a test run, when it ends, pass or fail, then its source and restored databases are dropped

## Workflow (`scripts/restore-check.test.mjs`, reads `restore-test.yml`)

- [ ] Given restore-test.yml, when it is read, then it runs monthly on a schedule and by hand, and the scheduled job only dispatches the workflow on `develop` with `actions: write` and no secret
- [ ] Given restore-test.yml, when it is read, then the restore job runs only on `develop`, in environment `dev`, one run at a time, with `contents: read`
- [ ] Given restore-test.yml, when it is read, then DATABASE_URL comes from secrets only in the dump step, is never echoed, and no step uploads an artifact or caches the dump
- [ ] Given restore-test.yml, when it is read, then the temporary Postgres is a service container whose major version matches the source, checked before the dump
- [ ] Given restore-test.yml, when it is read, then the self-test job runs `pnpm test:restore` on pull requests that change the restore scripts, with no secret
- [ ] Given restore-test.yml, when it is read, then the restore job checks out without keeping the git token (`persist-credentials: false`)

## Permissions

- [ ] Given the restore job, when it touches dev, then it only reads (dump and manifest); it never writes to dev
- [ ] Given a branch other than `develop`, when the restore job is started by hand, then it does not run and gets no `dev` secret

## Out of scope

- Reading the newest dump from the backup bucket (B182, blocked on the GCP project); the dump
  step is swapped then, the restore and check stay
- Quarterly manual full restore with timing; Storage files (photos) restore
- Staging and prod restores; alerts beyond GitHub's failed-run mail

## Known gaps (follow-ups)

- The dump uses the owner url (`secrets.DATABASE_URL`); read-only is only per session
  (`PGOPTIONS`, checked with `show transaction_read_only`). A read-only database role for this
  job comes with B182
- `restore.sh` makes the `jovi_api` role by hand; reading the `create role` lines from the
  migrations instead would keep it right when a migration adds a role
- The first real run is by hand on `develop` after merge (`gh workflow run restore-test.yml
  --ref develop`); the schedule only fires once the file is on `main`

## Changed by B182 (`../2026-12-22-1935-off-site-backups`)

The restore job reads the newest bucket backup; it no longer sees dev's `DATABASE_URL` or dumps dev.
Read-only is said in each transaction instead of `PGOPTIONS`.
