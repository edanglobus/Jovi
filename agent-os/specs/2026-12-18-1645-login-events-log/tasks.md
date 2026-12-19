# Tasks: Login log not tied to a business (B229)

Status: in progress
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Approval note: every line traces to Edan's answer on #130 ((b) a separate login log not tied to
a business, e.g. `audit.login_events`; a removed person keeps `code_invalid`), ADR 0015 (every
mint audited: user id, method, no values) and product spec 8.6 (append-only audit). New device
login needs a device id the API does not get: out of scope, question for Edan.

- [x] 1. Spec: shape, acceptance, standards
- [x] 2. Red: pgTAP `supabase/tests/login_events.sql`; vitest lines in
      `sms-codes.routes.test.ts` and `sms-codes.routes.db.test.ts`
- [x] 3. Green, database: migration `audit.login_events`, `audit.record_login`
- [x] 4. Green, API: `SmsCodeStore.recordLogin` (Postgres and memory), call after mint
- [ ] 5. `pnpm verify` green, reviews, retro, PR ready
