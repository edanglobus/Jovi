# Standards for this spec

- `security/permissions`: actions not roles; team list email only with `team.manage`
- `security/input-and-data`: zod on every input, rate limits per address and IP, neutral answers
- `security/secrets`: `LIMITS_HMAC_SECRET`, `EMAIL_API_KEY`, `SUPABASE_SECRET_KEY` only in
  the secret store and one adapter each
- `global/errors`: stable codes (`code_invalid`, `login_failed`, `password_rejected`), one
  neutral message each; `global/logging`: no email, phone, IP, code, token or password in logs
- `global/config`: caps are constants, `APP_LINK_BASE` is app config
- `api/http-contract`: each build row writes its routes in the contract first (ADR 0012)
- `api/integrations`: email port with its fake for every code email
- `database/rls`, `database/migrations`: new code table with no client read; new migrations
  only, never edit B33, B36 or B08's
- `database/audit-and-delete`: sign up, reset, login detail change and join audit rows, no values
- `testing/tdd`, `testing/permission-matrix`: one test per line, allow and deny
- `global/naming`: glossary words (invite, membership, technician)
