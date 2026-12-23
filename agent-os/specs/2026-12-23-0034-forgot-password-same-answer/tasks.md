# Tasks: Forgot password hides a failed send (B468)

Status: approved
Spec approved by: Edan OK'd "neutral answers everywhere" (B132 choice 3, issue #210, 2026-12-18).
Derived from it by autopilot on 2026-12-23. The 2 s is a technical default he has not seen

- [x] 1. Spec, contract, notes in the B132 spec
- [x] 2. Red: the lines of `acceptance.md`; replace the two old reset padding tests
- [x] 3. Green: `requestPasswordReset` and its send in `email-codes.ts`, the wait passed in
- [ ] 4. `pnpm verify` green, reviews (security too), retro, PR ready
