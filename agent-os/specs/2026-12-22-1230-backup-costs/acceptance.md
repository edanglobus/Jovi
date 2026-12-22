# Acceptance: Keep backup costs low

Each line becomes one test with the same words.

## Files (`scripts/backup/files.test.mjs`)

- [x] Given files in Storage, when the nightly copy runs, then only versions without a copy are copied, in any month
- [x] Given a copy whose file is gone, when the nightly copy runs, then it is on the list to mark, once
- [x] Given a marked copy whose file is there again, when the nightly copy runs, then it is on the list again
- [x] Given 20 or more files gone in one night and at least half of all, or simply all, when the nightly copy runs, then it leaves no list and fails, unless a person allowed it

## Marks (`scripts/backup/marks.test.mjs`)

- [x] Given today's list, when the marks job runs, then only the copies on the newest list get the time of the run
- [x] Given only yesterday's list, when the marks job runs, then nothing is marked and it fails
- [x] Given a list with a time in the future, when the marks job runs, then it does not count
- [x] Given a mark that fails, when the marks job runs, then the others are marked, it fails, and the log has counts only

## Storage client (`scripts/backup/gcs.test.mjs`)

- [x] Given a storage class, when a file is stored, then the object gets that class
- [x] Given a mark, when an object is marked, then only its custom time changes and the list shows it

## Download size (`scripts/backup/download.test.mjs`)

- [x] Given the backups of the last 30 days, when the daily backup ends, then it logs their number times the database size
- [x] Given 50 GB or more in 30 days, when the daily backup ends, then the line is a warning
- [x] Given the download size can't be read, when the daily backup runs, then every backup is stored, it passes and the log says so (`scripts/restore/backup.db.test.mjs`)

## Terraform (`scripts/backup/release.test.mjs`)

- [x] Given the Terraform module, when it is read, then only the marks job may edit objects, only under `files/`, it gets no secret, and only marked files are deleted
- [x] Given an environment's database schedule, when it is read, then only the frequent job follows it, dev has none and prod runs every 6 hours

## Checked by hand

- [ ] On dev: a deleted photo's copy gets its mark, and the marks job can't mark a database backup
