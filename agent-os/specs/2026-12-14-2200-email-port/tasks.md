# Tasks: Email port and config (B123)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14. Every line traces to
ADR 0020 points 2 and 3 (accepted by Edan) and product-spec "Integration rule" (customer email in V0)

- [x] 1. Save spec documentation
- [x] 2. Write failing tests from `acceptance.md` (red): `integrations/email/email.test.ts`,
      config lines in `platform/config.test.ts`
- [x] 3. `port.ts`, `fake.ts`, `resend.ts`, `index.ts` (green)
- [x] 4. `platform/config.ts`: three vars, `superRefine` for resend, `configSummary.email`
- [x] 5. `.env.example`: the three names under Integrations, safe local values
- [x] 6. Terraform: `api.email_provider` (default `fake`, validation `fake`/`resend`) and
      `api.email_from` (default empty) to `EMAIL_PROVIDER` and `EMAIL_FROM` in the stack env;
      `EMAIL_API_KEY = "email-api-key"` commented in each `envs/*.tfvars` `secret_env`
- [ ] 7. `pnpm verify` green, retro done, PR ready
