# Tasks: Web device id (B276)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

Approval note: every line traces to the B262 spec (device id from clients, web in local storage,
no id means no alert), the B44 phone device id lines and the B134 "Out of scope" line. The one
product question (keep or clear the id on log out) is answered in "Out of scope": keep it, as
the phone does.

- [x] 1. Spec: shape, acceptance, standards
- [x] 2. Red: `device-id.test.ts`, `password-steps.test.ts`
- [x] 3. Green: `device-storage.ts` (localStorage), `device-id.ts`, `deviceId` in `logIn`, the hook passes it
- [x] 4. Docs: `standards/web/app.md`, `apps/web/AGENTS.md` (device id is the one `localStorage` value; `tab-storage.ts` comment points to it)
- [ ] 5. `pnpm verify` green, reviews, retro, PR ready
