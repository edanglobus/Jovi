# References for B232

- Issue #228 (question and Edan's answer 2026-12-18); backlog B232
- Specs: B64 `../2026-12-15-0628-erase-job-gps`, B46 `../2026-12-13-2320-remove-person-sessions`,
  B116 `../2026-12-19-0215-tech-leaves-business`, B29 `../2026-12-13-2205-disable-tech`,
  B59 `../2026-12-15-0059-customer-erase`, B230 `../2026-12-18-2231-re-erase-after-restore`
- Migrations: `20261214030000_job_status.sql` (`job_events`, `refuse_event_change`,
  `erase_event_points`), `20261213232000_remove_person.sql` (B46 triggers on
  `identity.users.deleted_at`), `20261213170000_verified_user_phone.sql` (`clear_auth_phone`),
  `20261219102000_tech_leaves_business.sql` (`disable_member`, `leave_business`,
  `end_sessions_if_no_business`), `20261214172000_owner_board.sql` (`identity.member_name`),
  `20261215103400_fix_requests.sql` (`fix_request_answer`),
  `20261215020200_customer_erase.sql` (action seed pattern),
  `20261219020000_re_erase_after_restore.sql` (append-only erase list pattern),
  `20261219183000_email_codes.sql` (`identity.user_logins`)
- Design: none for an erase button in `design/` (checked 2026-12-19)
