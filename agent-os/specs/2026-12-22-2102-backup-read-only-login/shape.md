# Shape: Backup jobs log in with a read-only role (B405)

## Why

The jobs `backup-frequent`, `backup-daily`, `backup-release` and `backup-files` log in as `postgres`,
the owner of the database. They only read. A stolen backup identity could today change or drop
everything. After this, the database login of the jobs has no right to write to our data.

Not solved here: the identity of `backup-files` also reads `supabase-secret-key` (as before), and that
key can write to and delete from the database and Storage through Supabase's API. Only the identity of
the database jobs (`frequent`, `daily`, `release`) can now only read there.

## Can Supabase do it?

Read in Supabase's own source (`github.com/supabase/postgres`, commit `fa87b86`) and tried on a local
Postgres 16 with a `postgres`-like owner (no superuser, same rights as below):

| Question                                      | Answer                                                                                     | Sure?                      |
| --------------------------------------------- | ------------------------------------------------------------------------------------------ | -------------------------- |
| May `postgres` make a role with `bypassrls`?  | Yes: it has `createrole` and `bypassrls` itself (`10000000000000_demote-postgres.sql`)     | Source, local              |
| May it grant `pg_read_all_data`?              | Yes: it holds it `with admin option` (`20250605172253_...`); not in `reserved_memberships` | Source, local              |
| Does that read `auth` and `storage`?          | Yes: Postgres gives `select` on every table and `usage` on every schema, whoever owns them | Postgres docs, local       |
| Does Supabase use the same recipe?            | Yes: its own `supabase_read_only_user` is `login bypassrls` + `pg_read_all_data`           | Source                     |
| Does the pooler take our own login?           | Yes: `<role>.<ref>`, like `jovi_api_login` on 6543                                         | In use; 5432 not tried     |
| `vault`?                                      | Only the encrypted values. We don't use it and don't back it up                            | Not tried                  |
| Does **our hosted project** behave like this? | Not known: an older project may lack a grant                                               | **Only a run on dev says** |

Local trial: the new role ran the whole `dump.sh`; every write, `create table` and `set role` was
refused; it can write to none of our tables and call none of our `security definer` functions.

## What we build

1. **Job `backup-login`** (same image, `scripts/backup/login.mjs`, no schedule, run by hand). It makes
   the role, sets its password, then logs in as it through the pooler and proves it: may read all that
   a backup reads, may write nothing, and one full `dump.sh` works (thrown away). This is the "first
   check Supabase lets it", as one command, the same for every environment. Safe to run again
2. **Role `jovi_backup`**: `login bypassrls`, member of `pg_read_all_data` only,
   `default_transaction_read_only = on` (a second net: a session can turn it off, the missing rights are
   the real stop)
3. **Password**: Terraform makes it (`ephemeral` + `*_wo`), secret `backup-db-password`. No person sees it
4. **Switch** `backup.read_only_login` in `envs/<env>.tfvars`, default `false` = the owner, as today.
   `true`: the four jobs get user `jovi_backup.<ref>` and the new secret, and their identities lose
   access to the owner's password

## Decisions

- **Off by default.** On before the login exists would fail every backup, and with it every release.
  So this PR changes no login of a running backup; each environment is switched by its own one-line PR
  after `backup-login` passed there. It does change the image: the next Infra apply gives every job the
  new one, and `files.mjs` then sets `row_security = off` for the owner too. So `backup-files` is run once
  by hand right after that apply, before the switch. To undo, set `false`
- **No fall back to the owner.** Once on, a missing right fails the backup loudly. A fall back would
  need the owner's password, which is what we take away
- **A job, not a migration.** If Supabase refused the grant, a migration would block every
  release, and a password can't be in a migration. Not by hand like `jovi_api_login`: hand steps are
  not checked, and this one repeats for staging and prod
- **The owner's password** is then read by one backup identity, `backup-login`. It has no bucket rights and
  no schedule; only people and Terraform that may run jobs in the project can start it. The release
  workflow can't
- **Only a SCRAM hash is sent**, never the password: Supabase logs `alter role` statements
  (`log_statement = 'ddl'`)
- **Swap order**: the secret rights use `create_before_destroy`. Else a failed apply could leave the old
  job without its password
- **`files.mjs` sets `row_security = off`.** Without `bypassrls` Postgres shows an empty `storage.objects`
  and no error, so photos would silently not be copied. With it, that is an error. `pg_dump` does this
  itself
- **`pg_read_all_data`, not a list of grants**: a new table or schema is covered at once, and `postgres`
  may not be able to grant on `auth`. The price: the login also reads password hashes and sessions,
  as the owner does today
- **The write check looks at our schemas, `public`, `supabase_migrations`, `auth` and `storage` only.** On Supabase, extensions like
  `pg_net` may let every login write to their own queue tables, and we can't take that away
- **`security definer` functions**: `pg_read_all_data` opens every schema, so any such function that
  everyone may run can be called. One in our schemas fails the check. Others are only named in the log:
  Supabase ships some that we can't take away, and failing on them would make the job useless
- **Cron jobs**: the login may call `cron.schedule` if everyone may. A job runs with its own rights, but
  goes on after a new password. So a cron job it owns fails the check
- **Few and slow login tries** (5, 30 seconds apart), and the job itself is not tried again
  (`max_retries = 0`): the pooler may block a user after many wrong ones
- No migration: `20261223020000` stays free

## What can't be finished here

Code, local proof and Terraform are complete in this PR. Not proven: our hosted project. So B405 is only
done after these steps:

1. After promotion to `develop` and the Infra apply, Edan runs `backup-files` once by hand (new image,
   still the owner's login), then
   `gcloud run jobs execute backup-login --region=us-east1 --project=jovi-dev-q4k5 --wait`
2. It passes: a one-line PR sets `read_only_login = true` in `dev.tfvars`; then run `backup-daily` and
   `backup-files` once by hand. It fails: nothing changed, the log names the check
3. Prod: the same two steps when its first backup job is turned on, before the first real customer
