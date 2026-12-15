# Acceptance: Exit plan, migrations on plain Postgres (B181)

Each line becomes one test with the same words. Source: `agent-os/product/scale-1000.md` (B181),
backlog row B181 ("CI applies all migrations to plain Postgres with a short list of
Supabase-only parts (auth, storage, pg_cron, roles), fails on a new one; move checklist in
`infra/README.md`").

## Finding Supabase-only parts (`scripts/exit-plan.test.mjs`, no database)

- [ ] Given a migration that calls `auth.uid()` and reads `storage.objects`, when it is scanned, then it finds `auth.uid` and `storage.objects`
- [ ] Given a migration that grants to `authenticated`, `anon` and `service_role`, when it is scanned, then it finds those three roles
- [ ] Given a migration with `create extension if not exists pg_cron`, when it is scanned, then it finds `extension pg_cron`
- [ ] Given a migration that adds a table to the `supabase_realtime` publication, when it is scanned, then it finds `publication supabase_realtime` and not a role named `supabase_realtime`
- [ ] Given a Supabase name only inside a `--` or `/* */` comment, when it is scanned, then it is not found
- [ ] Given a name that only contains a role word (`authenticated_at`, `is_anon`), when it is scanned, then no role is found
- [ ] Given a migration that uses `vault.secrets` or `net.http_post`, when it is scanned, then it finds them

## The list (`scripts/exit-plan.test.mjs`)

- [ ] Given the real migrations and `scripts/db/supabase-only.json`, when the check runs, then it passes and prints one ok line per part (auth, storage, pg_cron, realtime, roles)
- [ ] Given a migration that uses a Supabase-only part not on the list, when the check runs, then it fails and names the part and the first migration file that uses it
- [ ] Given a list entry no migration uses, when the check runs, then it fails and names the entry
- [ ] Given a list entry (not an extension or publication) that `scripts/db/supabase-stub.sql` does not make, when the check runs, then it fails and names the entry
- [ ] Given a part on the list with no line in the "Leaving Supabase (exit plan)" section of `infra/README.md`, when the check runs, then it fails and names the part
- [ ] Given the check fails, when it exits, then the exit code is not zero and each problem is one `::error::` line with names and file names only

## Plain Postgres (`scripts/exit-plan.sh`)

- [ ] Given a stock Postgres with no pgTAP and no Supabase parts, when `scripts/exit-plan.sh` runs, then it loads the stub without pgTAP, applies every migration in order and exits 0
- [ ] Given a migration that fails on plain Postgres, when `scripts/exit-plan.sh` runs, then it stops, names that migration file and exits not zero
- [ ] Given a run, when it ends, pass or fail, then its throwaway database is dropped

## CI (`scripts/exit-plan.test.mjs`, reads `ci.yml`)

- [ ] Given ci.yml, when it is read, then job `exit-plan` runs `scripts/exit-plan.sh` and `node scripts/exit-plan.mjs` against a `postgres:17` service container
- [ ] Given ci.yml, when it is read, then job `exit-plan` uses no secret and only `contents: read`

## Move checklist (`infra/README.md`)

- [ ] Given `infra/README.md`, when it is read, then the "Leaving Supabase (exit plan)" section has one line per part on the list and says how to run the check and what to add for a new part

## Permissions

- [ ] Given a pull request from any branch, when job `exit-plan` runs, then it gets no secret and touches no hosted database (stock Postgres on the runner only)

## Out of scope

- Moving off Supabase, or choosing what replaces each part (Edan decides if price or limits
  force it, `scale-1000.md`)
- Loading real data into plain Postgres (the restore test, B183, covers that with the same stub)
- Scanning API code for Supabase calls (they sit behind ports with fakes; the checklist names
  them)
