# Shape: a limit on email changes, and three old functions go

Status: approved (autopilot dfcaf991). Rows: B585, B576

## 1. A person can ask for 5 email changes a day (B585)

Each finished change sends a notice to the old address. The notice always goes out
(`../2026-12-24-0430-email-cap-fair/`, part 3), so one person who changes their email again and again can
use up Resend's 100 emails a day, for every business.

- `requestEmailChange` takes one more check from the shared `RateLimits`: `email_change_per_user`, key = the
  user id, **5 in 24 hours** from the first one. No new table, function or env. The number is a constant in
  `password-logins.ts`, like `USERNAME_TRIES_PER_MINUTE`
- **At the request, not at the confirm.** No change without a code, so at most 5 codes and 5 notices per
  person in a window. A person never types a right code and is then refused
- **After the password check**: a wrong password spends nothing, so someone at an unlocked phone can't use
  up the owner's changes
- **Before the address is looked up**: a free and a taken address count and answer the same (B510)
- "Send a new code" and a fixed typo count too: each sends an email. That is why it is 5 and not 2 or 3
- A request that is then refused by an older limit (30 s wait, address, IP, day) has spent one. The app
  counts the 30 s down, so this is rare. Accepted: the other order needs a second transaction
- The notice itself does not change: always sent, never held back

### Contract

| Method | Path           | Access    | Answer           | Errors                                                                     |
| ------ | -------------- | --------- | ---------------- | -------------------------------------------------------------------------- |
| POST   | `/v1/me/email` | signed_in | 202, not changed | the same codes; 429 `rate_limited` also for this limit, with `Retry-After` |

Only the text of the 429 changes. `POST /v1/me/email/confirm` does not change.

## 2. Three old overloads go (B576)

| Function                                                    | Now called instead           |
| ----------------------------------------------------------- | ---------------------------- |
| `dispatch.send_offers(uuid, uuid, uuid[])`                  | 4 arguments, the last null   |
| `identity.create_invite(uuid, text, text, smallint, bytea)` | 7 arguments (channel, email) |
| `identity.resend_invite(uuid, uuid, bytea)`                 | 6 arguments                  |

Who calls them, read with `git grep` on 2026-12-24:

- **The API on dev** (`origin/develop`, 0fd99d0a): only the newer ones. So the version that runs next to
  the new database works
- **SQL functions**: none. The old ones only call the newer ones
- **The local seed** (`apps/api/scripts/seed-local.ts`): **calls the 5-argument `create_invite`**. It moves
  to the newer one in this PR
- **pgTAP**: about 25 files call the old ones, most for their fixtures. They move to the newer ones with
  null for the new arguments, which is what the old ones did. No expected answer changes
- `main` (2026-12-14) calls the 5-argument `create_invite`. As in `../2026-12-24-0040-clean-after-deploy/`:
  its database gets it made and dropped in one release, with the new API right after

One migration, `20261224171000_drop_old_overloads.sql`: three plain `drop function` with argument types,
no `cascade`. No table or row changes. Undo is a new migration that makes them again.

## Autopilot defaults (small, easy to change)

- 5 in 24 hours, and codes sent again count

## Touches

`apps/api/src/modules/identity`, `apps/api/scripts/seed-local.ts`, `packages/shared/src/contract/identity.ts`,
`apps/api/openapi.yaml`, `supabase/migrations`, `supabase/tests`, `supabase/AGENTS.md`. Tables: none.
