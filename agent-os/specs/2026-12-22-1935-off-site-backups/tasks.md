# Tasks: Off-site backups and a backup before every release

Status: in progress
Spec approved by: Edan on 2026-12-22 ("whatever you think is best", backup before every release)

- [x] 1. Snapshot dump, logins in the dump, restore from it
- [x] 2. Backup scripts and image: database, files, code
- [x] 3. Terraform: jobs, schedules, rights, how long copies are kept
- [x] 4. Release gate in the workflows; restore test reads the bucket
- [x] 5. Docs, backlog, retro, PR
- [ ] 6. After promotion to develop: real backup and restore on dev
