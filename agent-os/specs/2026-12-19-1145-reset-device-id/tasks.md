# Tasks: Reset log in sends the device id (B281)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

Approval note: every line traces to the B262 spec (device id from clients, HMAC only, new-device
rules), the B276 "Out of scope" line (log in after forgot password), the B44 device id lines and
the B132 reset flow. No new product rule: the notice rules are B262's, reused through
`audit.record_login`.

- [x] 1. Spec: shape, acceptance, standards; contract `deviceIdSchema` on `confirmPasswordReset`,
      `openapi.yaml` regenerated (route already served)
- [ ] 2. Red: contract, API route (memory and db), `password_login.sql`, shared, web, phone tests
- [ ] 3. Green: migration (`password_reset_save` four-argument overload, three-argument passes
      null, grants, `business_isolation.sql`), port and stores, `deviceHmacOf` helper used by all
      three logins, `confirmPasswordReset` passes the hmac
- [ ] 4. Clients: `finishPasswordReset` `deviceId`; web `saveNewPassword` and `use-log-in.ts`;
      phone one device id in `app-auth.ts` used by `use-log-in.ts` and `use-new-password.ts`
- [x] 5. Docs: B276 "Out of scope" line points to this spec
- [ ] 6. `pnpm verify` green, reviews, retro, PR ready
