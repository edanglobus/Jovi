# References: SMS send failure (B151)

- B42 spec: `agent-os/specs/2026-12-14-2030-sms-code-limits` (rules: nothing raw logged)
- B42 AI review finding: PR #127, comment on `application/sms-codes.ts` line 107
- Code: `apps/api/src/modules/identity/application/sms-codes.ts` (`sendSmsCode`),
  `adapters/http/sms-codes.routes.ts`, `apps/api/src/platform/http/errors.ts` (5xx log + report),
  `apps/api/src/integrations/sms` (port, fake)
- Contract: `packages/shared/src/contract/identity.ts` (`sendSmsCode`)
