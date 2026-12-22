# Tasks: Late answers touch only their session (B394, B396)

Status: approved
Spec approved by: Edan (backlog rows B394 and B396 from the PR 659 review, product spec security; derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation
- [ ] 2. Test stub first (red): `auth.fake.ts` gets a cookie jar by name (last write wins, shared by
      tabs), Supabase sessions that can die, and answers that can be held. Then the acceptance lines:
      API route tests, `session.test.ts`, `supabase-auth-client`, `web-session`, `web-auth`, `api`,
      `session-end`. Only the inputs listed in `shape.md` change in old tests
- [ ] 3. Contract: `endWebSession` body `{ userId }` and the three summaries, `pnpm contract` (with 4 and 5)
- [ ] 4. API: cookie per session, newest wins, older ended, log out by person (green)
- [ ] 5. Shared store: `signOut` clears only who it was asked for (green)
- [ ] 6. Web: `session-owner.ts`, log out by run, the left-over flag (green)
- [ ] 7. Web: own `storageKey` per page and the `jovi.log-out` channel (green)
- [ ] 8. Check in a real browser (Playwright, real `Set-Cookie`, held answers, two tabs): rows 1, 3, 5, 8, 14, 20, 21, 23, 27
- [ ] 9. Docs: `apps/web/AGENTS.md`, `standards/web/app.md` (one session owner, cookie per session),
      `standards/web` line on the `sessionStorage` flag, B390 `shape.md` Out of scope points here
- [ ] 10. `security-reviewer`, `pnpm verify` green, retro done, PR ready

Standards: `web/app.md`, `api/http-contract.md`, `security/input-and-data.md`, `testing/tdd.md`,
`global/naming.md`.
