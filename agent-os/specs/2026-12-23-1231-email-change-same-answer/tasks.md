# Tasks: Email change hides a failed send (B510)

Status: approved
Spec approved by: Edan (derived by autopilot) on 2026-12-23
From the login spec he approved on 2026-12-13 (issue #26): an email already used by another user
gets the same answer as a free one. Also "neutral answers", #210. He has not seen that an email
outage now shows no error here, or the 2 s

- [x] 1. Spec, contract, notes in the B132 and B278 specs
- [x] 2. Red: the lines of `acceptance.md`; replace the old email change and average padding tests
- [x] 3. Green: one shared send and wait in `email-codes.ts`, used by `requestEmailChange` and `requestPasswordReset`; remove `createSendPadding`
- [x] 4. `pnpm verify` green, retro, PR ready
- [ ] 5. Reviews (security too)
