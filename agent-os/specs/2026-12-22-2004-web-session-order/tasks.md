# Tasks: Late answers touch only their session (B394, B396)

Status: built, in review
Spec approved by: the autopilot run on 2026-12-22, not read by Edan. It rests on backlog rows B394 and
B396 (faults found in the reviews of PR 659 and PR 682) and product spec security. It changes no screen

- [x] 1. Save spec documentation
- [x] 2. Test stub first (red): `auth.fake.ts` gets a cookie jar by name (last write wins, shared by
      tabs), Supabase sessions that can die, and answers that can be held. Then the acceptance lines:
      API route tests, `session.test.ts`, `supabase-auth-client`, `web-session`, `web-auth`, `api`,
      `session-end`. Only the rules and inputs listed in `shape.md` change in old tests
- [x] 3. Contract: `endWebSession` body `{ userId }` and the three summaries, `pnpm contract` (with 4 and 5)
- [x] 4. API: cookie per session, newest wins, older ended, log out by person, at most 5 handled, uuid
      names only, the old cookie name cleared when seen (green)
- [x] 5. Shared store: `signOut` clears only who it was asked for, `start` drops a late read (green)
- [x] 6. Web: `session-owner.ts`, log out by run, the left-over flag, the 10 s limit (green)
- [x] 7. Web: own `storageKey` per page and the `jovi.log-out` channel (green)
- [x] 8. Check in a real browser (Playwright, real `Set-Cookie`, held answers, two tabs): rows 1, 3, 5, 8, 14, 20, 21, 23, 27,
      29, 30, 31, 33. Done on 2026-12-22 in Chromium: the built web on one origin with the real API app
      (its fake session port swapped for one with JWTs), all rows as in the table; also 12, 17 and 28
- [x] 9. Docs: `apps/web/AGENTS.md`, `standards/web/app.md` (one session owner, cookie per session),
      `standards/web` line on the `sessionStorage` flag, B390 `shape.md` Out of scope points here
- [ ] 10. `security-reviewer`, `pnpm verify` green, retro done, PR ready

Keep `WEB_STAY_LOGGED_IN` off in every environment until this is live (with B107's hand check).

Standards: `web/app.md`, `api/http-contract.md`, `security/input-and-data.md`, `testing/tdd.md`,
`global/naming.md`.
