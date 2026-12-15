# Standards for B123

- `api/integrations.md`: folder per kind, port in our words, fake default, vendor name only in
  the adapter and `index.ts`
- `global/config.md`: one zod schema, fail fast naming variables never values, safe defaults,
  `.env.example` is the list, schema + `.env.example` + Terraform in one PR
- `security/secrets.md`: `EMAIL_API_KEY` only in Secret Manager, never logged or in errors
- `infra/terraform.md`: env and `secret_env` set per environment in Terraform
- `global/errors.md`: our own error type, mapped from vendor answers
- `testing/tdd.md`, `testing/test-types.md`: adapter tests mock HTTP only (fake `fetch`)
