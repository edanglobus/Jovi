# References for B357

- Backlog B357 (review of #618), issue #189 (Edan: erased data is erased again after a restore)
- B230 `../2026-12-18-2231-re-erase-after-restore/`: `platform.re_erase`,
  `20261219020000_re_erase_after_restore.sql`, `scripts/restore/erased.sh`, `restore.sh`,
  `scripts/restore-check.mjs`
- B232 `../2026-12-19-2300-tech-deletion-request/`, B284 `../2026-12-19-0937-rejoin-after-erase/`
  (`identity.erased_members`, key `(business_id, user_id, erased_at)`)
- B323 `../2026-12-22-0130-delete-my-account/`: `20261222130000_delete_my_account.sql`
  (`identity.erase_member_data`, `identity.delete_my_account`), B327
  `20261222133000_feedback_erase.sql` (current `erase_member_data`)
- B356 changes `join_invite` and `create_business` in parallel: not touched here
