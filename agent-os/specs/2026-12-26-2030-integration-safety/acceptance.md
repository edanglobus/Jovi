# Acceptance: Safety fixes before integrations

## Supabase time limit

- [x] Given Supabase Auth never answers, when a session is minted, then the call stops after 10 seconds and throws the same 503 as when Auth is down
- [x] Given Storage never answers, when a link is signed, then the call stops after 10 seconds and throws StorageUnavailable

## Fakes in staging and prod

- [x] Given APP_ENV staging or prod and EMAIL_PROVIDER, PUSH_PROVIDER or LEAKED_PASSWORDS_PROVIDER fake or not set, when the config loads, then it fails naming each one
- [x] Given APP_ENV local or dev and only fakes, when the config loads, then it starts

## File storage on dev

- [x] Given Terraform, when the API env and dev's values are read, then STORAGE_PROVIDER comes from `storage_provider` and dev sets supabase

## Boundaries

- [x] Given a web or phone route that imports a file inside a feature, when boundaries run, then it fails
- [x] Given an integration that imports a module, or a file inside another integration, when boundaries run, then it fails
- [x] Given a platform file that imports an integration, when boundaries run, then it fails
- [x] Given imports through `index.ts`, when boundaries run, then they pass

## Modules in the database

- [x] Given a new function that reads or writes another module's table, when the database tests run, then they fail and name the function and the table
- [x] Given a line in the list that is no longer true, when the database tests run, then they fail and name it

## Permissions

No permission changes.

## Out of scope

- Moving today's cross-module reads behind doors
- The integration base: events, connected accounts, webhooks (own spec)
