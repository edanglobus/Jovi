# Shape: File backup reads with a read-only key (B419)

**Approved by Edan** on 2026-12-23 (#743), recorded in ADR 0015. Built with the switch off.

## Why

The job `backup-files` only reads files, but its identity holds `supabase-secret-key`. That key can
change or delete every file, login and row (ADR 0015, fifth use, B182; left open by B405). After this,
a stolen identity of that job can read the backed-up files, as today, and change nothing in Supabase.

## Why not as the logo reader does (B318)

`LogoReader` is read-only because its code refuses everything else; it still holds the full key. That
is fine inside the API, which has the key anyway. Here the key itself must go. What Supabase offers
(docs and `supabase/storage` source, read 2026-12-22):

| Way                                                 | Result                                                                                                                        |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| A second `sb_secret_` key                           | No: always acts as `service_role`. The Management API has a `secret_jwt_template` field; other roles in it are not documented |
| Storage's S3 access keys                            | No: full access to all buckets, past RLS                                                                                      |
| A token we sign for a read-only role                | No: needs our own signing key in the project, and that key can sign a token for any person                                    |
| A robot user with a session                         | No: password login is off; a session needs the secret key, or a refresh token that changes at each use                        |
| The API makes read links for the job                | No: one more use of the full key, on a public route that reaches every business                                               |
| **Our own key in a header, checked by Storage RLS** | **Chosen**: no Supabase right beyond the public key; the rule allows only reading                                             |

How sure: Storage sets `request.headers` and `storage.operation` for each request before RLS runs, and
its log keeps only a fixed list of headers, ours not among them (source). Not known: whether the hosted
gateway passes the header on and logs nothing of it. **Only the run on dev says**, so the switch is off.

## What we build

1. **Key** `backup-storage-key`: Terraform makes it (`ephemeral` + `*_wo`, 48 characters). Nobody sees it
2. **Migration** `20261223224000_backup_reads_files.sql`:
   - table `platform.backup_storage_key`: at most one row, `key_hash` (sha256, `bytea`) and `set_at` (default now). No
     `business_id` (it belongs to no business); RLS on, no policy, no grant. **Empty = the rule opens nothing**
   - `files.backup_may_read() returns boolean`, definer, run right for `anon` only: true when
     `storage.operation` is `storage.object.get_authenticated` and the sha256 of header `x-backup-key`
     equals the row
   - policy `backup_read` on `storage.objects`, `for select to anon`: the bucket is `job-media`, `receipts`,
     `logos` or `invoices`, and `(select files.backup_may_read())`, so the key is checked once per query. No insert, update or delete policy
3. **`backup-login`** also stores the hash (as the owner), then proves the key through real Storage: it
   reads one file; the same read without the key and with a wrong one is refused; so are listing files and
   making a signed link. No file in Storage yet: it fails and says so. Storage may answer a refused list
   with 200 and an empty list, so the content counts. An unclear answer (a fault, a limit) fails too.
   The settings of this check are looked at only after the login "is ready": without them the login is still made
4. **`files.mjs`**: with `BACKUP_STORAGE_KEY` set it sends `apikey: <publishable key>` and `x-backup-key`;
   without it, the secret key as today. Both set: it stops. Each read has a random value in its url, so a cache
   that ignores our header can't give the file to someone else
5. **Switch** `backup.read_only_storage` in `envs/<env>.tfvars`, default `false` = as today. `true`: the job
   gets the new key and the publishable key, and its identity loses the right on `supabase-secret-key`

## Decisions

- **Off until proven**, one environment at a time, undone by one line, as in B405. Its own switch, so
  that it can go back alone. Terraform refuses it without `read_only_login`: the owner's database password
  can write too
- **No fall back to the secret key**: a refused read fails the backup loudly
- **One operation only.** Without it, a stolen key could list names or make read links that outlive a new key.
  If Supabase renames the operation, reads are refused and the backup fails loudly
- **Buckets by name.** A new bucket is not open by itself. A test fails when a bucket is neither on the list
  nor `exports` / `imports`, so it can't be forgotten
- **The policy is for `anon` only**, so reads by people do not run it
- **Only the hash is in the database** (and so in the backups). The key is random, so a plain sha256 is enough
- The price: the key works from anywhere, as the secret key does today. New key: raise
  `backup.storage_key_version`, apply, run `backup-login` at once (with the switch on, `backup-files` fails in
  between)

## Steps for Edan (also go in `infra/README.md`)

After promotion to `develop`, Database migrate and the Infra apply; dev first, B405's steps done:

1. `gcloud run jobs execute backup-login --region=us-east1 --project=<project> --wait`
2. It passes: a one-line PR sets `read_only_storage = true`; after its apply run `backup-files` once by hand.
   It fails: the backups are unchanged, the log names the check
3. Undo: set it to `false` and apply. Leaked key: set a new one as above
4. After every restore run `backup-login` again: an older backup holds the hash of an older key

## Touches

`supabase/migrations`, `supabase/tests` (two named exceptions in `business_isolation.sql`), `supabase/AGENTS.md`,
`scripts/exit-plan.mjs`, `scripts/db/supabase-only.json` (the new Supabase setting), `scripts/backup`, `scripts/restore` (test),
`infra/terraform/modules/backup`,
`infra/terraform/stack`, `infra/terraform/envs`, `infra/README.md`, ADR 0015, `standards/database/rls.md`.
Tables: `platform.backup_storage_key` (new), a policy on `storage.objects`. No API route.
