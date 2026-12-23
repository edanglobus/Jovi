# Tasks: File backup reads with a read-only key (B419)

Status: built, switch off; waits for reviews, then the run on dev (task 9)
Spec approved by: Edan on 2026-12-23 (issue #743)

- [x] 1. Save spec documentation
- [x] 2. Edan approves the new key and rule: record it in ADR 0015 and `standards/database/rls.md`
- [x] 3. Red: pgTAP for the rule, tests for `files.mjs`, `login.mjs` and the Terraform
- [x] 4. Migration `20261223224000_backup_reads_files.sql`
- [x] 5. `files.mjs` reads with the new key; `login.mjs` stores the hash and checks the key
- [x] 6. Terraform: secret, `storage_key_version`, `read_only_storage` (`false`, with why), rights with
      `create_before_destroy`; fix the text of `supabase_secret_key_secret` ("Storage has no read-only key")
- [x] 7. `node scripts/backup/image.mjs --write`, then the steps, undo and new key in `infra/README.md`
- [ ] 8. `pnpm verify`, reviews (security and database too), retro, PR
- [ ] 9. After promotion, by Edan: run `backup-login` on dev, then the switch PR
