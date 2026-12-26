# Config and environments

Edan's rule: every environment is set through environment variables, easy to run when deployed,
following industry practice ([12-factor config](https://12factor.net/config)).

- **One build, many environments.** The same API image and app build run in dev, staging and prod
  (ADR 0009). Nothing environment-specific is baked in; only env vars change
- **Same names everywhere.** A variable has one name in local `.env`, CI, Cloud Run and EAS.
  `APP_ENV` says which environment it is (`local`, `dev`, `staging`, `prod`); `NODE_ENV` is only
  the Node build mode. Code branches on config values, never on the environment name
- **Typed and checked at startup.** One zod schema per app reads env once and fails fast with a
  clear message. API: `apps/api/src/platform/config.ts`. App: `apps/mobile/src/config.ts`, reading
  only `EXPO_PUBLIC_*` (`app.config.ts` reads `APP_VARIANT` at build: which of the two apps it makes, B630). Web: `apps/web/src/config.ts`, reading `/config.json` at startup
  (Vite would bake env into the build, ADR 0016). `config.json` is public, never holds a
  secret, and uses the same names as the app's `EXPO_PUBLIC_*` values; B95 adds its schema to
  the drift test. Nothing else reads `process.env` (Biome `noProcessEnv` fails anywhere
  else). Shared pieces (`appEnvs`, `optionalEnv`, `parseEnv`, the app schema) are in `@jovi/shared`.
  Errors name the bad variables, never their values
- **Safe defaults.** Missing optional values turn a feature off (deny by default), never on.
  Staging and prod don't start with a fake that answers "done" and does nothing (email, push)
  Fakes (`SMS_PROVIDER=fake`) are the default outside deployed environments
- **`.env.example` is the list.** Every variable the schemas know is in `.env.example` with a
  short comment and a safe local value or empty. A test fails when the schema and the file
  disagree. Never commit `.env`
- **Secrets only in stores** (see `security/secrets.md`): Secret Manager mounted by Cloud Run
  (`secret_env` in Terraform), EAS secrets for builds, GitHub environment secrets for CI.
  `EXPO_PUBLIC_*` values ship inside the app, so they are never secret
- **Infra owns deployed values.** Cloud Run `env` and `secret_env` are set in Terraform per
  environment, not by hand in the console. A new variable = schema + `.env.example` + Terraform in
  the same PR
- **Log the config shape, not values**: at startup log `APP_ENV` and which features are on
  (`configSummary` in the API)
- **Tests keep the list honest**: `.env.example` names = the app schemas, Terraform stack env
  names are API names, each `envs/*.tfvars` environment is an `APP_ENV` value
- **Plans are data, not config**: what a plan allows (techs, jobs or texts per month) and what it
  costs live in plan rows (schema `billing`), read through one check, `take` of `modules/billing` (B677), never in
  constants, env vars or scattered `if`s. Billing, SMS and tech-count code asks that check, so a
  price or limit change is a data change (Edan, 2026-12-14)
