# Tasks: Log in without SMS (B130)

Status: approved, spec only (no code in the B130 PR)
Spec approval: Edan approved the 6 choices on 2026-12-18 (issue #210)
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19 (B132 build notes)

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
  - B132 builds these lines: all of Emailed codes except the `email_change` confirm line (B37);
    all of Sign up; Phone rules lines 1, 2, 4, 5 and line 3 for forgot password only; Forgot
    password lines 1 to 5 and 7; Permissions lines 3 and 4. The rest wait for B37 or B38
    (`shape.md`, "B132 build")
  - also: `identity.user_logins` (login email + Argon2id hash), `PasswordHasher`,
    `integrations/leaked-passwords` port with a fake, `SessionMinter.ensureEmailUser`
  - [x] 2a. contract routes (done 2026-12-19), red tests (`test-writer`), API, migrations
  - [x] 2b. phone screens: Welcome, Create account, Email code, Forgot password, New password
- [ ] 3. **B37** password login API (login spec task 5, with this spec's changes): login route,
      lockout with "Forgot password", reset clears lock and sessions, Me > Login & security
      changes by current password and new-email code. Acceptance: Log in, Forgot password (lock and
      sessions), plus the login spec B37 lines that do not mention SMS
  - B37 builds and defers the lines listed in `shape.md`, "B37 build"
  - [x] 3a. contract routes (done 2026-12-19, not yet in `identityRoutes`)
  - [ ] 3b. red tests (`test-writer`), API, migrations
- [ ] 4. **B38** invite by share sheet and join: share text and `#` link in the phone app,
      `/auth/invites/preview`, `join_invite` without the phone match (new migration), team list
      login email, Invitation screen and Join sheet. Acceptance: Invite by share sheet and join
- [ ] 5. **B134** web log in by email or username + password and forgot password (needs B37,
      B131). Acceptance: Web
- [ ] 6. Each row: Permissions lines that touch it, `pnpm verify` green, security-reviewer,
      retro, PR
