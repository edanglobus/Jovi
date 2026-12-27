# B680 spike (throwaway proof)

Question: does a session the API makes (ADR 0015) take a 2-step code, and what do the token and the database say after?
Not production code, not run in CI. No Docker: the real Supabase Auth release binary, a throwaway database, all of
our migrations and the real `identity.custom_access_token_hook`.

```bash
mkdir /tmp/auth && cd /tmp/auth     # outside the repo
curl -sSfLO https://github.com/supabase/auth/releases/download/v2.195.0/auth-v2.195.0-x86.tar.gz
tar xzf auth-v2.195.0-x86.tar.gz
AUTH_DIR=/tmp/auth PGPORT=5432 <repo>/agent-os/specs/2026-12-26-2140-admin-door/spike/run.sh   # about 80 s
```

It needs Node 22, `psql` and a local Postgres 16 where `PGUSER` is a superuser with no password. It gives the role
`supabase_auth_admin` log in on that Postgres, so use one you can throw away. Keys are made in memory for each
run and never printed. Runs on 2026-12-26: `results-2.195.0.log`, `results-2.180.0.log`.

| Part | Question                                                   | Answer                                                                                    |
| ---- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 1    | Does a minted session reach `aal2`? Does our hook keep it? | Yes, the same session. `amr` has `totp` with its time next to the log in's `otp`          |
| 2    | Does it survive a refresh?                                 | Yes. The time stays the time of the code                                                  |
| 3    | The person's other sessions                                | **Every session with no code is ended.** A new log in can't add or remove a device        |
| 4    | The refresh token from before the code (the web's cookie)  | Still works, also after 31 s, and gives `aal2`                                            |
| 5    | A new code on the same session; many wrong ones            | The time moves to the new code. **25 wrong codes in a row, then the right one: accepted** |
| 6    | All devices deleted by an admin                            | 2.195 drops the session to `aal1`. **2.180 leaves it `aal2`, also after a refresh**       |

Not proved here: see "What the spike does not prove" in `../shape.md`.
