# Acceptance: Off-site backups and a backup before every release (B182, B231)

Each line becomes one test with the same words.

## Storage client (`scripts/backup/gcs.test.mjs`, fake Google server)

- [x] Given a file, when it is stored, then the call creates only (never overwrites) and the answer's MD5 must equal the file's
- [x] Given Google answers another MD5, an error or that the object exists, when a file is stored, then it fails and names only the status
- [x] Given more names than one page, when a prefix is listed, then every page is read

## Names (`scripts/backup/names.test.mjs`)

- [x] Given a kind and a time, when the object is named, then the name sorts by time and starts with the kind's prefix
- [x] Given names of several kinds, when the newest full backup is picked, then monthly, files and code never count and one older than the limit fails

## Database backup (`scripts/restore/backup.db.test.mjs`, local Postgres, fake Google server)

- [x] Given a source, when the daily backup runs, then it is restored and checked first, then stored, and the stored archive restores and passes the check
- [x] Given a source that changes during the dump, when it is dumped, then the dump and the manifest show the same moment and the backup passes
- [x] Given an archive that fails its restore check, when a release backup runs, then nothing is stored and it exits not zero
- [x] Given a month with no monthly copy, when the daily backup runs, then a monthly copy is stored in which no person's or customer's data is left and the ledger is the same
- [x] Given a month that has its copy, when the daily backup runs, then no second one is made
- [x] Given any run, when its log is read, then it holds no password, key, url or row value

## Files (`scripts/backup/files.test.mjs`)

- [x] Given files in Storage, when the nightly copy runs, then only versions without a copy are copied, in any month (changed by `2026-12-22-1230-backup-costs`)
- [x] Given `exports` and `imports`, when files are listed, then they are left out (made to expire)
- [x] Given one file that can't be read, when the copy runs, then the others are copied, the run fails, and the log has counts only
- [x] Given a file deleted while the copy runs, when it can't be read, then it is skipped and the run passes

## Code (`scripts/backup/code.test.mjs`)

- [x] Given a repository, when the weekly copy runs, then a bundle with every branch and tag is stored and can be cloned
- [x] Given the repository can't be read, when it runs, then nothing is stored and it fails

## Release gate and image (`scripts/backup/release.test.mjs`)

- [x] Given the backup job succeeds, when a release asks for it, then the release goes on
- [x] Given the backup fails, when a release asks for it, then the step fails
- [x] Given the right to start it was just granted, when a release asks for a backup, then a refusal is tried again up to the limit
- [x] Given the job does not exist yet, when a release asks for it, then it waits, and fails after the limit
- [x] Given db-migrate.yml, when it is read, then no migration step runs before the backup succeeded
- [x] Given deploy.yml and deploy-env.yml, when they are read, then prod backs up before the new version starts, and only a rollback to a version that was live skips it
- [x] Given each env's tfvars, when it names a backup image, then its tag is the hash of the image's source files

## Restore test (`scripts/restore-check.test.mjs`)

- [x] Given restore-test.yml, when it is read, then it restores the newest bucket backup with a read-only identity and never sees the dev url

## Permissions

- [x] Given the Terraform module, when it is read, then backup jobs can create and list but not delete objects, and only the files job gets the Storage key

## Out of scope

- Alerts on a missed backup (B403); timed full restore into a new Supabase project (B404)
