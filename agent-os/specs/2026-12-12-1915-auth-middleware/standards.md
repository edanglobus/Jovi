# Standards for this spec

- `security/permissions`: check actions, not roles; deny by default; tests for allow and deny
- `api/modules` (middleware order), `api/http-contract` (every route declares its permission)
- `global/errors`: stable codes, safe messages; `global/logging`: no tokens or phones in logs
- `database/rls`, `database/migrations`: new migration only, functions with empty search path
- `security/secrets`: no keys in code; public keys come from the JWKS URL
- `testing/tdd`: one test per acceptance line, same words, seen failing first
