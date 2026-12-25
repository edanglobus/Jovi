# Standards for the time limit and offline writes

- `api/http-contract.md`: one client for every call; keys on once-only routes. The limit gets a line here
- `web/app.md`: API calls and the one query client. The offline write gets a line here
- `global/reuse.md`: `withinLimit` moves down to shared, no second one
- `global/constants-and-text.md`: one named constant; words in `en.ts`
- `global/naming.md`: simple words
- `testing/tdd.md`, `testing/test-types.md`: fake timers, no real waits
