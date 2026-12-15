# Tasks: SMS code login hardening (B150)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation (no route or contract change, no migration)
- [ ] 2. Write failing tests from `acceptance.md` (auth-session minter, application, repo DB) (red)
- [ ] 3. Session port: `sessionMayExist` on `mint` errors from the `verify` step on; fake switch
- [ ] 4. `verifySmsCode`: release only without the flag, `sms_code_kept_spent` warn; no-live-code
      path calls `addWrongTry(NO_CODE_ID)` (green), refactor
- [ ] 5. Update the B42 spec rules ("Right code, claim then mint", "Same timing") and its
      acceptance line on the minter failing; `pnpm verify` green, retro, PR
