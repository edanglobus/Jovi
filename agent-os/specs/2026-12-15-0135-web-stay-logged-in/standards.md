# Standards for B118

- `security/secrets.md`: no token in code, logs, errors or answers; only the public Supabase url and publishable key on the web
- `security/input-and-data.md`: zod at the edge (body, cookie), rate limit per address on public routes
- `security/permissions.md`: public routes name `noBusinessCheck`; the web hides, the API decides
- `api/http-contract.md`: contract first, routes outside `/v1` are `public`, errors listed
- `database/rls.md` and `supabase/AGENTS.md`: definer functions granted only to `jovi_api`, listed in `business_isolation.sql`; the only write to `auth.*` is `sessions.not_after`; log out goes through GoTrue
- `web/app.md`: session rules, `t()`, tokens only, one supabase-js importer
- `global/encapsulation.md`: vendor calls only in `integrations/auth-session`, with a fake
- `global/config.md`: one new public app config key `EXPO_PUBLIC_WEB_STAY_LOGGED_IN` (optional, default off); cookie and limits are constants; no CORS origin
- `testing/*`: Given/When/Then names, fakes for the session port, fixed clock, pgTAP one assertion per line
- ADR 0015 (API mints and owns sessions), ADR 0016 (owner web), ADR 0020 (password log in later, B134)
