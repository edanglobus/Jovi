# Acceptance: Backup jobs log in with a read-only role (B405)

Each line becomes one test with the same words.

## Making the login (`scripts/restore/login.db.test.mjs`, local Postgres, in `pnpm test:restore`)

The owner in these tests is like Supabase's `postgres`: no superuser, `createrole`, `bypassrls`,
`pg_read_all_data` with admin option; other roles own `auth` and `storage`.

- [x] Given an owner like Supabase's, when `login.mjs` runs, then the login exists with `bypassrls`, `pg_read_all_data` and nothing more, and it passes
- [x] Given the login exists, when `login.mjs` runs again with a new password, then the new one works and the old one doesn't
- [x] Given an owner that may not grant `pg_read_all_data` or `bypassrls`, when `login.mjs` runs, then it fails, names the step and leaves no login behind
- [x] Given a login that can write to one of our tables, `auth` or `storage`, or has another role, when `login.mjs` checks it, then it fails and names what is too much
- [x] Given a login that may change a sequence, run a `security definer` function in one of our schemas, or that owns a cron job, when `login.mjs` checks it, then it fails and names what is too much
- [x] Given a `security definer` function outside our schemas that everyone may run, when `login.mjs` checks the login, then it passes, and its log names the function and what was checked
- [x] Given the pooler does not know the new password yet, when `login.mjs` logs in, then it tries again up to the limit, then fails
- [x] Given any run, when its log and the statements it sends are read, then they hold no password

## Backing up with it (`scripts/restore/login.db.test.mjs`)

- [x] Given the read-only login, when the daily backup runs, then it is stored, and its row counts, ledger and logins equal those of the owner's backup
- [x] Given the read-only login, when it lists the files in Storage, then it gets the same list as the owner
- [x] Given a login without `bypassrls`, when a database or files backup runs, then it fails and stores nothing, never an empty backup

## Permissions

- [x] Given the read-only login, even with its read-only setting turned off, when it writes to our tables, `auth` or `storage`, makes a table or takes another role, then Postgres refuses
- [x] Given every migration, when the read-only login's rights are read, then it can run no `security definer` function of ours

## Terraform and image (`scripts/backup/release.test.mjs`)

- [x] Given no `read_only_login`, when the Terraform is read, then it is `false` and the jobs keep the owner's login
- [x] Given `read_only_login = true`, when the Terraform is read, then the four database jobs use `jovi_backup` and its secret, and only the identity of `backup-login` may read the owner's password
- [x] Given a switch of the login, when the Terraform is read, then the new secret right is made before the old one goes
- [x] Given the job `backup-login`, when the Terraform is read, then it has no schedule, no right on the bucket, and the release workflow can't start it
- [x] Given the job `backup-login`, when the Terraform is read, then a failed run is not started again; the other jobs try once more
- [x] Given the new password, when the Terraform is read, then it is made with write-only arguments and is in no output

## Out of scope

- The run on dev and prod and the switch to `true` (Edan, steps in `shape.md` and `infra/README.md`)
- A login that can't read password hashes and sessions either
- Alerts on a failed backup (B403), a full restore into a new project (B404)
