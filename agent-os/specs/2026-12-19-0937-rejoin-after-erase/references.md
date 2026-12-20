# References for B284

- PR #468 AI review question; backlog B284; issue #228 (Edan's erase answer)
- Specs: B232 `../2026-12-19-2300-tech-deletion-request`, B08 invites, B36 restore
- Migrations: `20261219230100_erase_member.sql` (`identity.erased_members`, `member_name`,
  `erase_member`), `20261213200500_tech_invites.sql` (`identity.join_invite`: new membership
  row when the old one has `deleted_at`; refuses a removed person)
- Design: none needed (no screen)
