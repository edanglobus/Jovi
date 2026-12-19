# References

- Login spec: `agent-os/specs/2026-12-13-0840-login/shape.md` (SMS code, limits, client IP,
  trade-offs), task 3 in its `tasks.md`
- ADR 0015 `agent-os/decisions/0015-session-after-api-check.md` and the spike in
  `specs/2026-12-13-0840-login/spike/` (admin `generate_link` + `verify`, placeholder email)
- ADR 0013 (no password in Supabase), ADR 0014 (API database role), ADR 0012 (contract first)
- B52 join limit `specs/2026-12-14-1900-join-rate-limit` (first `clientIp`, in-memory limiter)
- Product spec 8.6 and `reference/v0-acceptance.md` (login by phone + SMS code)
- Existing code: `apps/api/src/integrations/sms`, `apps/api/src/platform/http/client-ip.ts`,
  `apps/api/src/platform/db.ts` (`asSystem`), `packages/shared/src/phone.ts` (`phoneSchema`)
