# Tasks: Web session follow-ups (B442)

Status: built
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

Derived, not read by Edan. It rests on backlog row B442 (review of PR 687), specs B118, B390 and
B394/B396, and product spec security. The small card (SR 1) is the autopilot run's decision.

- [x] 1. Save spec documentation
- [x] 2. `security-reviewer` on this spec before any code: 11 points, all in the spec
- [x] 3. Failing tests from `acceptance.md`: `session-owner.test.ts`, `session-end.dom.test.tsx`,
      `web-sessions.routes.test.ts` (red). Lines for rows 37, 38, 39, 44, 50 and 54, "refused" of row 36
      and the two "no such warning" lines may pass already: they guard. So do "ended at Supabase"
      (row 45) and "logs in with the box on" (row 52)
- [x] 4. Web: `session-owner.ts`, `tab-session.ts`: changes 1, 3 and 4, the `loggedOutAt` map goes (green)
- [x] 5. Web: change 2, the owner's state, the card and `session-end.tsx` (green); look at it at 390 px too
- [x] 6. API: the count in `endOlder` (green)
- [x] 7. Docs: `standards/web/app.md`, the flag's two values and what a 401 does after a press
- [x] 8. `code-reviewer`, `spec-verifier`, `security-reviewer`, `pnpm verify` green, retro done, PR ready

Standards: `web/app.md`, `global/logging.md`, `global/security.md`, `testing/tdd.md`, `global/naming.md`.
