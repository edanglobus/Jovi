---

name: local-run
description: Use to run Jovi on this computer, log in as the demo owner or tech, or call the local API with a real token (curl, /docs, a script) without typing a code.
---

# Local run and demo log in

Full guide for people: `agent-os/product/local-run.md`. Needs Docker and a root `.env` copied
from `.env.example` (never read or print `.env`).

1. `pnpm local:db`: local Supabase with every migration. If it says the database is "not ready"
   (Docker just started), run it again
2. `pnpm local:seed`: demo business `5eed0000-0000-4000-8000-000000000001`, owner and tech
3. `pnpm --filter @jovi/api dev` (and web or mobile if you need a screen)

## Log in without typing a code

- Apps: owner `+1 555 555 0100`, tech `+1 555 555 0101`, code `123456` (test codes in
  `supabase/config.jsonc`, no SMS)
- API: `TOKEN=$(pnpm -s local:token owner)` (or `tech`), then
  `curl -H "authorization: Bearer $TOKEN" "localhost:8080/v1/board?businessId=5eed0000-0000-4000-8000-000000000001"`.
  On http://localhost:8080/docs press Authorize and paste the token. It lasts an hour

## Rules

- There is no auth bypass in the API, on purpose: the token is a real one from local GoTrue,
  signed with the local ES256 key, so RLS, permissions and the token hook run as in prod.
  Never add a header, env flag or fake user that skips the token check in `apps/api/src`
- `local:seed` and `local:token` refuse any non-local Supabase or database url
- Unit and route tests don't need any of this: they use fakes (`createApp(deps)` with a fake
  token verifier, `createFakeDb`). DB tests use `scripts/db-test.sh` or `pnpm test:db`
- Never `supabase link` or `config push` with `supabase/config.jsonc` (a test guards workflows)
