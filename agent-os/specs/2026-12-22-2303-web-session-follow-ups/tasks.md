# Tasks: Web session follow-ups (B442)

Status: draft, waits for the security review in task 2
Spec approved by: not yet; the autopilot run decides (derived by autopilot, not read by
Edan). It rests on backlog row B442 (review of PR 687), specs B118, B390 and B394/B396, and product
spec security

- [x] 1. Save spec documentation
- [ ] 2. `security-reviewer` on this spec before any code
- [ ] 3. Failing tests from `acceptance.md`: `session-owner.test.ts`, `web-sessions.routes.test.ts` (red).
      Lines for rows 37, 38, 39, 44 and 50 and "no such warning" pass already: they guard
- [ ] 4. Web: `session-owner.ts`, the three changes (green)
- [ ] 5. API: the count in `endOlder` (green)
- [ ] 6. Docs: `standards/web/app.md`, the flag's line says that a 401 does not end a tab whose log out was pressed
- [ ] 7. `code-reviewer`, `spec-verifier`, `security-reviewer`, `pnpm verify` green, retro done, PR ready

Standards: `web/app.md`, `global/logging.md`, `global/security.md`, `testing/tdd.md`, `global/naming.md`.
