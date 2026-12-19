# Standards: B175

- `global/config.md`: env vars only, typed schema, safe default, `.env.example` is the list, same names everywhere
- `security/secrets.md`: never log the url or a password; the summary logs the mode only
- `api/integrations.md`: vendors only behind ports (the guard wraps ports, not vendors)
- `infra/terraform.md`: a difference between envs is a variable with a comment; validation on inputs
- `global/logging.md`: the pooler warning is a structured log, no values
- `testing/tdd.md`, `testing/test-types.md`: unit tests with the fake db, one `*.db.test.ts` line for the real db
