# References: SMS code login hardening (B150)

- Finding: B42 security review, recorded as backlog row B150 (bookkeeping PR #175); B42 PR #127
- B42 spec: `agent-os/specs/2026-12-14-2030-sms-code-limits` (claim then mint, same timing)
- B151 spec: `agent-os/specs/2026-12-15-1607-sms-send-failure` (same file, send side)
- Code: `apps/api/src/modules/identity/application/sms-codes.ts` (`verifySmsCode`, `mintFor`),
  `application/ports.ts`, `adapters/db/sms-codes.repo.ts`, `adapters/db/sms-codes.memory.ts`,
  `adapters/http/sms-codes.routes.ts` (`LoginUnavailable` to 503)
- Minter: `apps/api/src/integrations/auth-session` (`port.ts`, `supabase.ts` `mint`, `fake.ts`,
  `unavailable.ts`)
- SQL: `supabase/migrations/20261214210000_sms_code_limits.sql` (`sms_add_wrong_try`,
  `sms_release_code`), unchanged
- Learning 2026-12-14 [api]: claim in a short transaction, mint outside, release on failure
