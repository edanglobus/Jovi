# Tasks: SMS send failure answers a typed 503 (B151)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation, contract error `sms_unavailable` on `sendSmsCode`
- [x] 2. Write failing tests from `acceptance.md` (contract, application, route) (red); `pnpm contract`
- [x] 3. `sendSmsCode` catches the SMS port throw: constant log and report, `err("sms_unavailable")`
- [x] 4. Route maps `sms_unavailable` to 503 `AppError` with no cause (green), refactor
- [x] 5. Update the B42 spec rule list (send failure line), `pnpm verify` green, retro, PR
