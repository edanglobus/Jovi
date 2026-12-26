# Tasks: customer emails get a reply address (B722)

Status: approved
Spec approved by: Edan (his answer A on #829, 2026-12-26; details derived by autopilot)

- [x] 1. Spec
- [x] 2. Failing tests: `supabase/tests/customer_reply_address.sql`, the messaging, Resend adapter and legal page tests (red).
      Tests that say "no `replyTo`" or a receipt or "on the way" key by its old text change with this spec
- [x] 3. Migration `20261227145000_customer_reply_address.sql`
- [x] 4. `reply-address.ts`, `customer-email.ts`, the five use cases, the estimate words
- [x] 5. `already_sent`: port, Resend adapter, `platform/email-failure.ts`, the wrap in messaging, the shared key helper
- [x] 6. Privacy Policy with its date, ADR 0020 point 4
- [x] 7. `pnpm verify` and `pnpm test:db` green, reviews (code, spec, security, db), retro, PR. If PR 982 merged first, merge
      `pre-develop` in and keep both sides
