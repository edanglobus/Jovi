# Acceptance: Environment config per the config standard (B53)

Sources: Edan's project instruction 11 and `standards/global/config.md` (12-factor: env vars
only, typed schema that fails fast, `.env.example` is the list, same names in every environment,
`APP_ENV` says which one, one build promoted, deny by default, log the shape not the values).
API lines become vitest in `apps/api/src/platform/config.test.ts`; app schema lines in
`packages/shared/src/config/app-config.test.ts`.

## API config

- [x] Given no env, when the API config loads, then APP_ENV is local and fakes are on
- [x] Given APP_ENV set to dev, staging or prod, when the config loads, then it is kept
- [x] Given an unknown APP_ENV, when the config loads, then it fails and the message names APP_ENV
- [x] Given a bad value in a secret variable, when the config loads, then the message names the variable but never shows its value
- [x] Given a loaded config, when its summary is logged, then it has APP_ENV and which features are on, and no url, key or secret

## App config

- [x] Given no EXPO_PUBLIC_ values, when the app config loads, then APP_ENV is local and the API url is not set
- [x] Given EXPO_PUBLIC_API_URL that is not a url, when the app config loads, then it fails and the message names the variable but not its value
- [x] Given an EXPO_PUBLIC_API_URL with a trailing slash, when the app config loads, then the slash is dropped
- [x] Given empty values from .env.example, when the app config loads, then they count as not set

## One list, same names

- [x] Given .env.example, when its names are compared with the API schema, then every non EXPO_PUBLIC_ name is in the API schema and the other way round
- [x] Given .env.example, when its names are compared with the app schema, then every EXPO_PUBLIC_ name is in the app schema and the other way round
- [x] Given the Terraform stack, when its API env names are read, then each one is a name the API schema knows
- [x] Given each Terraform environment file, when its secret env names are read (commented ones too), then each one is a name the API schema knows
- [x] Given each Terraform environment file, when its environment is read, then it is an APP_ENV value

## Permissions

- No route or data access changes; nothing to check by role or business

## Out of scope

- EAS build profiles per stage (with the first app build)
- Sentry setup (ADR 0005); real SMS and push providers (B30, later)
- Using the app config (API client in B11)
