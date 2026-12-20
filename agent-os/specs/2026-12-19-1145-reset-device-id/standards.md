# Standards for B281

- `api/http-contract.md`: optional body field, no new error code; one shared `deviceIdSchema`
- `database/migrations.md`: new migration only (never edit a merged one); expand: new overload,
  the old door kept for a running API; `db-migration` skill
- `database/rls.md`, `database/audit-and-delete.md`: `security definer`, grant to `jovi_api`
  only, add the signature to `business_isolation.sql`; login log stays append-only
- `security/secrets.md`, `security/input-and-data.md`: the id is no secret and no personal data;
  only its HMAC is kept, never logged
- `global/reuse.md`, `global/encapsulation.md`: one `deviceHmacOf`, one schema, one device id
  per app; clients reuse `createDeviceId`
- `testing/tdd.md`, `test-types.md`: Given/When/Then names, memory and real database tests
- Earlier specs: B262 `../2026-12-18-2330-new-device-login/`, B276
  `../2026-12-19-0850-web-device-id/`, B44 `../2026-12-19-0731-phone-password-login/`, B132
  `../2026-12-15-0510-login-without-sms/`
