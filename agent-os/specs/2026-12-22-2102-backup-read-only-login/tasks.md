# Tasks: Backup jobs log in with a read-only role (B405)

Status: built, reviewed; waits for the run on dev (task 7)
Spec approved by: autopilot rule (backlog row B405), 2026-12-22; Edan confirms at promotion

- [x] 1. `scripts/backup/login.mjs`: make the role, send a SCRAM hash, log in with retries, check
      rights, run one `dump.sh`. Test in `scripts/restore/login.db.test.mjs`, added to `test:restore`
- [x] 2. `files.mjs`: list with `set local row_security = off`
- [x] 3. Image: `login` in `entrypoint.sh`, the file in `Dockerfile` and `SOURCES`, then
      `node scripts/backup/image.mjs --write`
- [x] 4. `modules/backup`: password secret, identity `login` (keep it out of the bucket's reader list, which
      takes all identities today), job `backup-login`, switch, `create_before_destroy`; `random` in
      `versions.tf`; variable through `stack`; `read_only_login` in both tfvars (`false`, with why)
- [x] 5. `infra/README.md`: how to make the login, switch, undo, and change the password (raise the
      version, apply, run `backup-login` at once: backups fail in between)
- [x] 6. `pnpm verify`, reviews (security too), retro, PR
- [ ] 7. After promotion, by Edan: run `backup-login` on dev, then the switch PR (steps in `shape.md`)
