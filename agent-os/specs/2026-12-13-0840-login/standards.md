# Standards for this spec

- `security/permissions`: check actions, not roles; deny by default; tests for allow and deny
- `global/errors`: stable codes, safe messages (one neutral login error); `global/logging`: no
  passwords, codes, tokens or phones in logs
- `api/http-contract`: login and username routes are in the REST contract (PR #24) first
- `database/rls`, `database/migrations`: username on `identity.users` (no `business_id`, person
  reads only their own row), unique among all users, deleted ones too (no partial index), new migration
- `testing/tdd`: one test per acceptance line, same words, seen failing first
- `global/naming`: simple words, glossary terms (membership, invite)
- `security/secrets`: HMAC server secret for lockout keys; `security/input-and-data`: username
  and password input, rate limits
- `database/audit-and-delete`: audit rows with no values, deleted usernames never reused
- `api/integrations`: leaked-password, SMS and email ports, each with a fake
- `testing/permission-matrix`: direct Supabase calls refused (no password, no email provider)
