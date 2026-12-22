# References for B323

- Backlog B323 and roadmap "Release basics" (Edan 2026-12-22); glossary "Delete my account"
- Design: `design/v4/v0-release/` (`phone-delete-account` 294:532, `web-delete-account` 308:2037)
- B232 erase `../2026-12-19-2300-tech-deletion-request/` (`identity.erase_member`,
  `identity.erased_members`), B284 `../2026-12-19-0937-rejoin-after-erase/`
- B305 / B320 `../2026-12-21-0026-web-past-members-erase/`, `../2026-12-21-1427-web-past-member-balance/`
  (`ledger.tech_balances`)
- B116 `../2026-12-19-0215-tech-leaves-business/` (`last_manager`,
  `identity.end_sessions_if_no_business`)
- B37 own-login audit rows with no business: migration `20261219210000_password_login.sql`
