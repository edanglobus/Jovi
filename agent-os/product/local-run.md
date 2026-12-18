# Run Jovi on your computer

Local only: your own database, fake SMS, push and email. Nothing here reaches a hosted project.
Built in B246. Tested on Linux with Docker; on Windows use PowerShell and Docker Desktop.

## Once

1. Install Node 22, Git and Docker Desktop (keep Docker running). For the phone: Expo Go
2. `corepack enable`, clone the repo, `git checkout pre-develop`, `pnpm install`
3. `cp .env.example .env` (PowerShell: `copy .env.example .env`). The example already holds the
   local values, including the fixed public key every local Supabase uses

## Each time

| Step | Command                          | What you get                                                                                |
| ---- | -------------------------------- | ------------------------------------------------------------------------------------------- |
| 1    | `pnpm local:db`                  | Local Supabase in Docker with every migration (first run downloads images, several minutes) |
| 2    | `pnpm local:seed`                | Demo business "Demo Home Services", owner and tech (safe to run again)                      |
| 3    | `pnpm --filter @jovi/api dev`    | API on http://localhost:8080 (`/docs` lists the routes)                                     |
| 4    | `pnpm --filter @jovi/web dev`    | Owner web on http://localhost:5173                                                          |
| 5    | `pnpm --filter @jovi/mobile dev` | Phone app: scan the QR code with Expo Go                                                    |

Log in with a test phone and code `123456` (no SMS is sent; see `supabase/config.jsonc`):

- Owner: `+1 555 555 0100` (web and phone)
- Tech: `+1 555 555 0101` (phone)

Stop the database with `pnpm local:db:stop`. Studio (tables) is on http://localhost:54323.

## Phone on the same Wi-Fi

`127.0.0.1` on the phone is the phone. In `.env` set `EXPO_PUBLIC_API_URL` and
`EXPO_PUBLIC_SUPABASE_URL` to your computer's Wi-Fi address, e.g. `http://192.168.1.20:8080` and
`http://192.168.1.20:54321`, then restart step 5. The web keeps working with these.

## How it fits together

- `pnpm local:db` (`scripts/local-db.mjs`): makes `supabase/signing_keys.json` once (gitignored;
  the API takes only ES256/RS256 tokens), runs Supabase CLI 3.7 `start`, then lets the local
  `postgres` user act as `jovi_api` (the API runs every call as that role; ADR 0014)
- `supabase/config.jsonc`: test phone codes, the signing key, and the access token hook that
  puts the caller's businesses in the token
- `pnpm local:seed` (`apps/api/scripts/seed-local.ts`): logs both people in through GoTrue, then
  calls `identity.create_business`, `jobs.load_trade_pack`, `identity.create_invite` and
  `join_invite` as the API would. Refuses any non-local url
- The web dev server answers `/config.json` from the root `.env` and forwards `/v1` to the API
  (`apps/web/scripts/dev-config.ts`): the API sends no CORS headers
- `supabase/config.jsonc` is for this computer only. Never `supabase link` + `config push` with
  it (that would put test codes on a hosted project); `db-migrate.yml` pushes from a folder
  without it
- Real login without SMS (email + password) is B130 to B134; until then the test phones are the
  way in locally
