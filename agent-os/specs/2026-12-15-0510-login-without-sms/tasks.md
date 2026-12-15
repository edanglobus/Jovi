# Tasks: Log in without SMS (B130)

Status: draft, spec only (no code in the B130 PR)
Spec approval: waiting for Edan (security): the 6 choices at the top of `shape.md`

Build rows take their acceptance sections. Each row writes its own contract routes first
(ADR 0012), red tests (`test-writer`), then code.

- [x] 1. Save spec documentation (B130)
- [ ] 2. **B132** login without SMS (needs B123, B131 designs, this approval):
  - email code store and limits (`identity` module, new migration: email code table with
    purpose, no client read), shared limit logic with B42 where it fits, email via the port
  - routes `/auth/sign-up/codes`, `/auth/sign-up`, `/auth/password-resets`,
    `/auth/password-resets/confirm`; sessions through `SessionMinter` (new "make email user")
  - migration: drop the B33 unique live-phone index, the B36 phone = auth phone trigger and
    sync; `create_business` without the verified-phone check
  - phone app: Welcome leads with email, Sign up, Email code, Forgot password screens from
    B131; SMS code screens off in V0
  - acceptance: Emailed codes, Sign up, Phone rules, Forgot password (routes)
- [ ] 3. **B37** password login API (login spec task 5, with this spec's changes): login route,
      lockout with "Forgot password", reset clears lock and sessions, Me > Login & security
      changes by current password and new-email code. Acceptance: Log in, Forgot password (lock and
      sessions), plus the login spec B37 lines that do not mention SMS
- [ ] 4. **B38** invite by share sheet and join: share text and `#` link in the phone app,
      `/auth/invites/preview`, `join_invite` without the phone match (new migration), team list
      login email, Invitation screen and Join sheet. Acceptance: Invite by share sheet and join
- [ ] 5. **B134** web log in by email or username + password and forgot password (needs B37,
      B131). Acceptance: Web
- [ ] 6. Each row: Permissions lines that touch it, `pnpm verify` green, security-reviewer,
      retro, PR
