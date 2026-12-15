# Standards for B163

- `web/app.md`: session rules (refresh token only in the HttpOnly cookie, access token in memory, one supabase-js importer)
- `security/input-and-data.md`: rate limit per address on public routes; the web must not spend it in a retry loop
- `security/secrets.md`: no token in test names, logs or errors
- `testing/*`: Given/When/Then names, fake clock, stubbed fetch, no network; one line, one test
- `global/naming.md`: simple words; `REFRESH_RETRY_MS` stays the one retry constant
- `agents/context-upkeep.md`: fix the B118 acceptance line and the infra README note in this PR
