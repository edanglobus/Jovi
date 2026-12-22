# Shape: Off-site backups and a backup before every release (B182, B231)

## Why

Edan (2026-12-22): back up the database, files and code, and "do backup before every release to
prod". He left the how to us. The bucket and an empty job module exist since bootstrap; nothing
fills them. Source: `reference/infrastructure.md#backups` layers 5 and 6, issue #189 (customer
data in backups 90 days at most).

## What runs

One image (`scripts/backup/Dockerfile`: Postgres 17 tools and server, node, git), five Cloud Run
jobs. Each job has only the rights it needs.

| Job              | When (UTC)       | Writes                                                        |
| ---------------- | ---------------- | ------------------------------------------------------------- |
| `backup-hourly`  | :07 every hour   | `hourly/<time>.tar.gz`                                        |
| `backup-daily`   | 03:22            | `daily/<time>.tar.gz`; the month's first also `monthly/`      |
| `backup-release` | before a release | `release/<time>.tar.gz`                                       |
| `backup-files`   | 04:37            | `files/<yyyy-mm>/<bucket>/<path>@<changed at>`, new ones only |
| `backup-code`    | Sunday 05:52     | `code/<time>.bundle` (dev only: one repo, one copy)           |

- **One point in time**: `dump.sh` holds one database snapshot; the dump and the manifest both
  read it. Before, a write during the dump failed the run, which a live hourly job can't have
- **Checked before stored**: `daily` and `release` restore their own archive into a throwaway
  Postgres inside the job and run `restore-check.mjs`. Any failure: nothing stored, job fails.
  `hourly` only checks that the archive is complete and readable
- **Stored for sure**: an upload creates, never overwrites (`ifGenerationMatch=0`), and Google's
  MD5 must equal ours
- **Create only**: the jobs can add objects and list names; they can't read, change or delete
- The dump also holds `auth.users` and `auth.identities` (login emails), so people can log in
  after a real restore. Sessions and refresh tokens are left out on purpose

## 90 days for customer data (B231)

`daily`, `release` and `files` are deleted after 80 days, `hourly` after 30. Google keeps a deleted
object 7 more days and may delete a day late: 88 at most. Files are copied again into each new
month's folder, so a live file always has a copy and a deleted one ages out.
`monthly` (7 years) is made from the restored copy after **everyone** in it was erased with our own
erase (`platform.re_erase`) and every column marked personal in `audit.columns` was emptied, so a new
personal column is covered the day it is marked. Money, jobs, ids and the business's own details stay.
Logins, invites, codes and queues are left out. Its personal columns have no "not null" or checks: it
is for looking things up, not for a live restore.

## Release gate

`db-migrate.yml` runs `backup-release` before it touches a database, so every dev release has it
today. `deploy-env.yml` does the same for prod, which has no migration job yet. Failed or missing
backup: the release stops. Only a rollback to a version that was live in
prod skips it.

## Image

Terraform owns the jobs, so the image is a reviewed line in `envs/<env>.tfvars`. Its tag is the
hash of its source files; a test fails when they differ. `deploy.yml` builds a missing tag, and
the Terraform apply waits for it.

## Restore test (B183)

Reads the newest bucket backup (a read-only identity, dev only) instead of dumping dev, and fails
when it is older than 26 hours.

## Not here

Alerts (B403, needs a new cloud right), a timed full restore into a new Supabase project (B404),
a read-only database login for the jobs (B405), locking the retention (cannot be undone: Edan, on prod), a separate project for backups.
