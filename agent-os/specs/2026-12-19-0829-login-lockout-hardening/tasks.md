# Tasks: Login lockout hardening (B274)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

Traces to: product-spec Auth ("Lockout after 5 wrong passwords"), login spec
`2026-12-13-0840-login` (lockout lines) and the approved B37 build in
`2026-12-15-0510-login-without-sms/shape.md`; review findings on PR #453.

- [x] 1. Spec: shape, acceptance, standards (no route or contract change; migration
      `20261219220000_login_attempt_ip_lock`)
- [x] 2. Red (`test-writer`): API tests (memory and real database) for the per-account lock and
      the limit names; pgTAP and a parallel test for the IP cap
- [x] 3. Green: `account` lock key in log in, Me checks and reset; separate username limit error;
      replace `identity.login_attempt_take` with the IP advisory lock first
- [ ] 4. Ship
  - [x] `pnpm verify` green
  - [ ] `scripts/db-test.sh` green (CI)
  - [x] Reviews (code, security, spec), findings fixed
  - [ ] Retro, PR ready
