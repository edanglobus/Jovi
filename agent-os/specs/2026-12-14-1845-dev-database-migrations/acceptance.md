# Acceptance: Connect to the Supabase dev project and migrate it from CI

Each line becomes one test with the same words.

## Smoke check (`scripts/db-smoke.test.mjs`)

- [x] Given a Supabase url like https://<ref>.supabase.co, when the project ref is read, then it is <ref>; for any other host it is empty
- [x] Given the migration files, when the schemas they create are read, then each `create schema` name is listed once
- [x] Given migration files and a remote history missing one, when migrations are compared, then that check fails and names the missing version
- [x] Given every check passes, when the smoke check runs, then it exits ok and prints one ok line per check
- [x] Given a table without RLS in one of our schemas, when the smoke check runs, then it fails and names the table
- [x] Given the publishable and secret keys swapped, when the smoke check runs, then the key kind check fails
- [x] Given Auth answers 401 to the secret key, when the smoke check runs, then that check fails with the status code
- [x] Given the custom access token hook is off, when the smoke check runs, then it warns and still passes
- [x] Given the Management API refuses the access token, when the smoke check runs, then the hook check warns with the status and the run still passes
- [x] Given any check fails or throws, when the output is read, then no env value (url, password, key, token) appears in it
- [x] Given a SUPABASE_URL that is not https://<ref>.supabase.co, when the smoke check runs, then it fails before any key is sent
- [x] Given a database url, when it is turned into psql settings, then host, port, user, password and database go to PG* env vars and ssl is required

## Workflow (`scripts/db-smoke.test.mjs`)

- [x] Given db-migrate.yml, when it is read, then it runs in each deploy to dev and by hand, from develop only, in the GitHub environment, one run per environment at a time
- [x] Given GOOGLE_MAPS_API_KEY set, when the smoke check runs, then the maps key check is ok and never shows the key; not set, it warns and still passes (ADR 0019)
- [x] Given db-migrate.yml, when it is read, then the smoke check gets GOOGLE_MAPS_API_KEY from secrets
- [x] Given db-migrate.yml, when it is read, then the Supabase CLI is pinned and the push uses --remote with DATABASE_URL from secrets, never echoed

## API config (`apps/api/src/platform/config.test.ts`, ADR 0019)

- [x] Given GOOGLE_MAPS_API_KEY, when the config loads, then it is kept; empty means not set
- [x] Given a loaded config, when its summary is logged, then it shows only `maps: true/false`, never the key
- [x] Given the app config, when its names are read, then no Maps key ships in the phone or web build

## App config (`packages/shared`)

- [x] Given EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY set to an sb_publishable_ key, when the app config loads, then it is kept
- [x] Given EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY set to an sb_secret_ key, when the app config loads, then it fails and names the variable, never the value
- [x] Given EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY set to a legacy service_role JWT, when the app config loads, then it fails

## Out of scope

- Staging and prod migrations, API deploy, `jovi_api` login password
