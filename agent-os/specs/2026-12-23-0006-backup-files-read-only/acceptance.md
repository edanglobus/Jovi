# Acceptance: File backup reads with a read-only key (B419)

Each line becomes one test with the same words.

## The access rule (`supabase/tests/backup_reads_files.sql`)

- [ ] Given no stored key, when `anon` reads files with any `x-backup-key` or none, then it gets no rows
- [ ] Given a stored key, when `anon` reads with the right key and the operation `storage.object.get_authenticated`, then it gets the files of `job-media`, `receipts`, `logos` and `invoices`
- [ ] Given a stored key, when `anon` reads with a wrong, empty or missing key, or with no request headers at all, then it gets no rows and no error
- [ ] Given the right key, when `anon` reads `exports` or `imports`, then it gets no rows
- [ ] Given the right key, when the operation is another one (list, sign, S3) or missing, then it gets no rows
- [ ] Given every bucket, when compared with the rule, then each is open to the key or is `exports` or `imports`

## Permissions (`supabase/tests/backup_reads_files.sql`)

- [ ] Given the right key, when `anon` adds, changes or deletes a file, then nothing changes
- [ ] Given a signed-in person of business A who sends the right key, when they read files of business B, then they get no rows
- [ ] Given `anon`, `authenticated`, `service_role` or `jovi_api`, when they read or change `platform.backup_storage_key`, then Postgres refuses
- [ ] Given `authenticated` or `jovi_api`, when they run `files.backup_may_read`, then Postgres refuses

## Reading files (`scripts/backup/files.test.mjs`)

- [ ] Given `BACKUP_STORAGE_KEY`, when a file is read, then the request holds the publishable key and `x-backup-key`, and no secret key
- [ ] Given no `BACKUP_STORAGE_KEY`, when a file is read, then the secret key is used as before
- [ ] Given both keys, or `BACKUP_STORAGE_KEY` without a publishable key, when the job starts, then it stops before any request and names the settings, not their values
- [ ] Given `BACKUP_STORAGE_KEY` and a Storage that refuses it, when the job runs, then it fails and does not try the secret key

## Making and checking the key (`scripts/restore/login.db.test.mjs`, a fake Storage)

- [ ] Given an owner like Supabase's, when `backup-login` runs, then the hash of the key is stored, and a second run with a new key replaces it
- [ ] Given Storage lets the key read one file and refuses the rest, when `backup-login` checks it, then it passes
- [ ] Given Storage answers the same read without a key or with a wrong one, lists files or makes a signed link, when `backup-login` checks it, then it fails and names what is too much
- [ ] Given no file in Storage, when `backup-login` checks the key, then it fails and says there is nothing to try it on
- [ ] Given any run, when its log and the statements it sends are read, then they hold no key

## Terraform (`scripts/backup/release.test.mjs`)

- [ ] Given no `read_only_storage`, when the Terraform is read, then it is `false` in every environment and `backup-files` keeps `supabase-secret-key`
- [ ] Given `read_only_storage = true`, when the Terraform is read, then `backup-files` gets the new key and the publishable key, and no backup identity may read `supabase-secret-key`
- [ ] Given a switch, when the Terraform is read, then the new secret right is made before the old one goes
- [ ] Given the new key, when the Terraform is read, then it is made with write-only arguments, is in no output, and only the identities `files` and `login` may read it

## Out of scope

- The run on dev and prod and the switch to `true` (Edan, steps in `shape.md`)
- The API's own uses of the secret key (ADR 0015, uses one to four)
- Alerts on a failed backup (B403)
