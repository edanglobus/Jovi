# Tasks: Clear the saved reads when the session ends (B390)

Status: approved
Spec approved by: Edan (backlog row B390 from the PR 640 review, product spec security and 8.6, V0 acceptance F1; derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation
- [x] 2. Write failing tests (red): `session-run`, `session-end` (dom), `api`, `supabase-auth-client`,
      `draft-store` and the New job drawer. Its tests that write `jovi.newJob.<businessId>` move to
      the key with the user id; what they check stays the same
- [x] 3. `session-run.ts` in auth and its door; the late refresh check (green)
- [x] 4. `session-end.tsx`, used by `main.tsx` (green)
- [x] 5. The run check in `api.ts` (green)
- [x] 6. Draft key with the user id, `clearDrafts` on end (green)
- [x] 7. Docs: `apps/web/AGENTS.md` and `standards/web/app.md` (per-person state goes with the run)
- [x] 8. Review fixes: B's cookie in A's tab, runs instead of people for late refreshes, the token
      wait, refusals, the logo PUT and the setup refresh (failing test first for each)
- [x] 9. A new log in waits for older cookie calls (`cookie-calls.ts`), up to 3 s (failing test first)
- [x] 10. `pnpm verify` green, retro done, PR ready

Standards: `web/app.md`, `testing/tdd.md`, `global/naming.md`.
