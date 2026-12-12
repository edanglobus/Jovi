# Secrets

- No secret in code, in the app bundle, or in git. gitleaks runs in CI
- Local: `.env` (git-ignored). Names in `.env.example`. Agents never read `.env`
- API: Google Secret Manager. App: EAS Secrets. CI: GitHub OIDC to GCP, no JSON keys
- Separate keys per environment (dev, staging, prod)
- Read env vars only in `apps/api/src/platform/config.ts`, checked with zod at startup
