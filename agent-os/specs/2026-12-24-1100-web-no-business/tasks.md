# Tasks: the web after a refusal (B566)

Status: in progress
Spec approved by: Edan (approved specs named in `shape.md`, derived by autopilot) on 2026-12-24
Choices those leave open are autopilot's: which of today's words a code gets, and dropping only the refused read.

- [x] 1. Spec
- [x] 2. Failing tests from `acceptance.md` (red). Guards say so in the test
- [x] 3. `query-client.ts`, `session-end.tsx`
- [x] 4. `features/ui`: `heldState`, `useWasRefused`, `assignErrorReason`
- [x] 5. Reads: jobs, customers, money, calendar, notifications, team
- [x] 6. Copies in React state and placeholders (table in `shape.md`)
- [x] 7. Writes: words and read again
- [x] 8. `apps/web/AGENTS.md`: the client's rule and `useWasRefused`
- [x] 9. `pnpm verify` green, retro
- [ ] 10. Reviewers

About 400 lines of code without tests; if more, writes go to a second PR
