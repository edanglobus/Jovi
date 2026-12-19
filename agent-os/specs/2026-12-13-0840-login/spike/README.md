# B43 auth spike (throwaway proof)

Proof for ADR 0015. Not production code, not run in CI. It needs Docker, Node 22 and `psql`.
Config comes from env vars; `run.sh` fills them from `supabase status` (local demo keys only).

```bash
cd agent-os/specs/2026-12-13-0840-login/spike
./stack.sh on                          # phone provider on (dummy Twilio + Send SMS hook)
for s in setup a a2 a3 b c e f g h; do ./run.sh $s; done   # logs: results-phone-on.log
./stack.sh off                         # phone provider off = the recommended setup
for s in i j a3; do ./run.sh $s; done                      # logs: results-phone-off.log
```

Section `k` runs the real `identity.custom_access_token_hook` (log: `results-real-hook.log`).
Apply the repo's `supabase/migrations/*.sql` to this stack's `postgres` database in order, run
`grant jovi_api to postgres`, set the hook uri in `supabase/config.jsonc` to
`pg-functions://postgres/identity/custom_access_token_hook`, then `./stack.sh off && ./run.sh k`.

| Section    | Question                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------ |
| a, a2, a3  | admin `generate_link` + `verify` (phone only, temporary email, placeholder email = winner) |
| b          | API signs its own ES256 JWT                                                                |
| c          | random one-time password + password sign-in, and the shape.md trigger                      |
| e, f, g, h | Supabase phone OTP: hook-delivered code, try cap, direct client calls, shared limits       |
| i, j       | phone provider off: what clients lose, how the API creates a user and mints                |
| k          | the real access token hook on a minted session                                             |

No secret is stored here: the keys are the CLI's public local demo keys, the Twilio values are
dummies, and `supabase/.gitignore` keeps `.temp` out. `stack.sh` runs `supabase stop` first, which also stops any other local Supabase stack you have
running. `proof.mjs` refuses a non-local URL. Stop the stack with `npx supabase stop`. Sections
`e` to `h` test ADR 0015 way d (hook-delivered code); the other letters match the ADR.
