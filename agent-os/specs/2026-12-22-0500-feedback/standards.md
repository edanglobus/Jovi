# Standards for B327

- `api/http-contract.md` (contract first, idempotent POST, `signed_in` plus `assertMember` for
  the person's own records), `api/modules.md` (new `support` module), `api/events.md` (outbox
  event, idempotent listener), `api/integrations.md` (email port and fake)
- `database/migrations.md`, `rls.md` (every table has `business_id` and RLS, definer writes),
  `money-and-time.md` (UTC `timestamptz`)
- `security/permissions.md`, `security/input-and-data.md` (input checked, no markup from user
  text), `security/secrets.md` (`SUPPORT_EMAIL` is config, not a secret)
- `global/config.md` (schema + `.env.example` + Terraform in one PR, required with resend),
  `global/logging.md` (ids and reasons only), `global/errors.md`, `constants-and-text.md`
  (`feedbackLimits`), `encapsulation.md`, `naming.md`, `reuse.md` (email port, `rateLimits`,
  `notRetriedReason`)
- `infra/terraform.md` (stack env var)
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
