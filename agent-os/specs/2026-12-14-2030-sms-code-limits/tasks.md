# Tasks: SMS code login with limits and real client IP (B42)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14. Every line traces to
product-spec 8.6, the login spec `2026-12-13-0840-login` (approved by Edan, issue #26) and ADR
0015; the two open questions in `shape.md` are out of scope here

- [x] 1. Save spec documentation; contract for `sendSmsCode` and `verifySmsCode` (`RouteError` 503) in `contract/identity.ts`, exported but not yet in `identityRoutes`: the pre-push hook
      runs the drift test (served = contract), so they join `identityRoutes` in task 6 with their
      handlers, then `pnpm contract`, `pnpm format`, commit `openapi.yaml`
- [ ] 2. Failing tests from `acceptance.md` (red): contract, client IP, config, identity send and
      verify, `SessionMinter` adapter, pgTAP `supabase/tests/sms_codes.sql`
- [ ] 3. Migration (`db-migration` skill): three tables, policy, `identity.user_id_by_phone`
- [ ] 4. Config `TRUSTED_PROXY_COUNT`, `LIMITS_HMAC_SECRET`, `SUPABASE_SECRET_KEY`; `.env.example`;
      Terraform `env` / `secret_env`; `clientIp(c, trustedProxyCount)`
- [ ] 5. `integrations/auth-session`: port, fake, unavailable, Supabase adapter (`new-integration`)
- [ ] 6. Identity: send and verify use cases, HMAC helper, Postgres repo with the advisory lock,
      routes mounted on `/auth/*` with `limitBody()`; wire in `app.ts` and `server.ts`
- [ ] 7. Docs: `standards/database/rls.md` exceptions, `infra/README.md` rotation note, login spec
      task 3, `platform/http/client-ip.ts` comment, ADR 0015 consequences
- [ ] 8. `pnpm verify` green, reviewers (`security-reviewer`, `db-reviewer`), retro, PR body
