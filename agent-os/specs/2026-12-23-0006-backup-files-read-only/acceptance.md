# Acceptance: File backup reads with a read-only key (B419)

Each line becomes one test with the same words.

## The access rule (`supabase/tests/backup_reads_files.sql`)

- [x] Given no stored key, when `anon` reads files with any `x-backup-key` or none, then it gets no rows
- [x] Given a stored key, when `anon` reads with the right key and the operation `storage.object.get_authenticated`, then it gets the files of `job-media`, `receipts`, `logos` and `invoices`
- [x] Given a stored key, when `anon` reads with a wrong, empty or missing key, or with no request headers at all, then it gets no rows and no error
- [x] Given the right key, when `anon` reads `exports` or `imports`, then it gets no rows
- [x] Given the right key, when the operation is another one (list, sign, S3) or missing, then it gets no rows
- [x] Given many files, when `anon` reads them in one query, then the key is checked once, not once per file
- [x] Given every bucket, when compared with the rule, then each is open to the key or is `exports` or `imports`

## Permissions (`supabase/tests/backup_reads_files.sql`)

- [x] Given the right key, when `anon` adds, changes or deletes a file, then nothing changes
- [x] Given a signed-in person of business A who sends the right key, when they read files of business B, then they get no rows
- [x] Given `anon`, `authenticated`, `service_role` or `jovi_api`, when they read or change `platform.backup_storage_key`, then Postgres refuses
- [x] Given `authenticated` or `jovi_api`, when they run `files.backup_may_read`, then Postgres refuses

## Reading files (`scripts/backup/files.test.mjs`)

- [x] Given `BACKUP_STORAGE_KEY`, when a file is read, then the request holds the publishable key and `x-backup-key`, and no secret key
- [x] Given two reads of one file, when they are sent, then each url has its own random value, so no cache can answer one with the other
- [x] Given no `BACKUP_STORAGE_KEY`, when a file is read, then the secret key is used as before
- [x] Given both keys, or `BACKUP_STORAGE_KEY` without a publishable key, when the job starts, then it stops before any request and names the settings, not their values
- [x] Given `BACKUP_STORAGE_KEY` and a Storage that refuses it, when the job runs, then it fails and does not try the secret key

## Making and checking the key (`scripts/restore/login.db.test.mjs`, a fake Storage)

- [x] Given an owner like Supabase's, when `backup-login` runs, then the hash of the key is stored, and a second run with a new key replaces it
- [x] Given Storage lets the key read one file and refuses the rest, when `backup-login` checks it, then it passes
- [x] Given Storage answers the same read without a key or with a wrong one, lists files or makes a signed link, when `backup-login` checks it, then it fails and names what is too much
- [x] Given a cache that keeps the answer to the right key for everyone, when `backup-login` checks the key, then it fails: the same url also opens without a key
- [x] Given no storage key, no publishable key or no Supabase url, when `backup-login` runs, then the login is made and "is ready", and only then it fails and names what to set
- [x] Given no file in Storage, when `backup-login` checks the key, then it fails and says there is nothing to try it on
- [x] Given any run, when its log and the statements it sends are read, then they hold no key

## Terraform (`scripts/backup/release.test.mjs`)

- [x] Given no `read_only_storage`, when the Terraform is read, then it is `false` in every environment and `backup-files` keeps `supabase-secret-key`
- [x] Given `read_only_storage = true`, when the Terraform is read, then `backup-files` gets the new key and the publishable key, and no backup identity may read `supabase-secret-key`
- [x] Given `read_only_storage = true` without `read_only_login = true`, when Terraform runs, then it stops and says so
- [x] Given the API settings, when the Terraform is read, then the schema `files` is not open to the API
- [x] Given a switch, when the Terraform is read, then the new secret right is made before the old one goes
- [x] Given the new key, when the Terraform is read, then it is made with write-only arguments, is in no output, and only the identities `files` and `login` may read it

## Out of scope

- The run on dev and prod and the switch to `true` (Edan, steps in `shape.md`)
- The API's own uses of the secret key (ADR 0015, uses one to four)
- Alerts on a failed backup (B403)
