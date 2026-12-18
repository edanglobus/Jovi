# Tasks: New device login alert (B262)

Status: in progress
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Approval note: every line traces to Edan's yes on 2026-12-18 (flag a login from a new device and
tell the person), product spec 8.6 ("new device login" in the audit log) and the B229 login log.
Telling the owner, a device list and signing out other devices are out of scope.

- [x] 1. Spec: shape, acceptance, standards
- [ ] 2. Contract: `deviceId` on verifySmsCode, `new_device_login` category with no switch
- [ ] 3. Red: pgTAP `supabase/tests/new_device_login.sql`; vitest lines (contract, API, inbox)
- [ ] 4. Green, database: column, check, validate, `audit.record_login` with a device, notice
- [ ] 5. Green, API: hmac of the device id, `recordLogin(userId, method, deviceHmac)`
- [ ] 6. Green, phone app: one i18n key
- [ ] 7. `pnpm verify` green, reviews, retro, PR ready
