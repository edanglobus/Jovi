# References for B123

- `agent-os/decisions/0020-email-first-customer-messages.md` points 2 to 4
- `agent-os/product/reference/product-spec.md` "Integration rule"
- Pattern: `apps/api/src/integrations/push`, `sms` (picker, fake), `auth-session` (fetch
  injected, fake fetch in tests, errors without bodies)
- Resend send email API: `POST /emails`, Bearer key, `Idempotency-Key` header, answer `{ id }`
  (resend.com/docs/api-reference/emails/send-email)
