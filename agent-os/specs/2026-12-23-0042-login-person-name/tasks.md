# Tasks: login answers the person's name

Status: approved
Spec approved by: Edan on 2026-12-22 (the approved picture `design/v4/ux-review/web-today.png` and
backlog B483), derived by autopilot on 2026-12-23. Choices left open are decisions in `shape.md`.

- [x] 1. Spec, contract and `openapi.yaml`
- [x] 2. Failing tests from `acceptance.md` (red), and the changed tests in `shape.md`
- [x] 3. API: `identity.my_name()` (migration, pgTAP), `nameOf` in the store (Postgres and memory), `getMyLogin` answers it
- [x] 4. Web: `myLoginQuery` and `firstNameOf` in `features/ui`, the footer, the greeting
- [x] 5. `apps/web/AGENTS.md`; a note in `2026-12-22-2001-web-today-v4/shape.md` that B483 adds the name to its greeting (same clock rule)
- [x] 6. Look at it in a real browser, wide and 390 px, with a long name
- [ ] 7. `pnpm verify` green, retro, PR ready
