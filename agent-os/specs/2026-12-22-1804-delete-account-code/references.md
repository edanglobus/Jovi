# References for B391

- Edan's answer: issue #623, point 4 (2026-12-22); backlog B391, B324
- Delete: `../2026-12-22-0130-delete-my-account/`, latest `identity.delete_my_account` in
  `20261222180100_first_business_lock.sql`, `identity.erase_account_data` in
  `20261222160100_restore_reerase_people.sql`
- Email codes: `../2026-12-15-0510-login-without-sms/` (choices 2 and 3, "B37 build"),
  `20261219183000_email_codes.sql`, `20261219210000_password_login.sql` (`user_id` binding),
  `apps/api/src/modules/identity/application/email-codes.ts`
- Same pattern in use: `requestEmailChange` / `confirmEmailChange` in `password-logins.ts`
