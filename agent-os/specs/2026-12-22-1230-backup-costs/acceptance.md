# Acceptance: Keep backup costs low

Each line becomes one test with the same words.

## Files (`scripts/backup/files.test.mjs`)

- [x] Given files in Storage, when the nightly copy runs, then only versions without a copy are copied, in any month
- [x] Given a copy whose file is gone, when the nightly copy runs, then it is marked once with the time of the run
- [x] Given a marked copy whose file is there again, when the nightly copy runs, then its mark is renewed
- [x] Given an empty file list and many copies, when the nightly copy runs, then nothing is marked and the run fails
- [x] Given a mark that fails, when the nightly copy runs, then the others are marked and the run fails

## Storage client (`scripts/backup/gcs.test.mjs`)

- [x] Given a storage class, when a file is stored, then the object gets that class
- [x] Given a mark, when an object is marked, then only its custom time changes and the list shows it

## Terraform (`scripts/backup/release.test.mjs`)

- [x] Given the Terraform module, when it is read, then only the files job may edit objects, only under `files/`, and only marked files are deleted
- [x] Given an environment's database schedule, when it is read, then only the frequent job follows it, dev has none and prod runs every 6 hours

## Checked by hand

- [ ] On dev: a deleted photo's copy gets its mark, and the files job can't mark a database backup
