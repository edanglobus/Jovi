# Tasks: Owner job notices open the job (B584)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-24, refreshed 2026-12-26

- [x] 1. Save spec documentation
- [ ] 2. Failing tests from `acceptance.md` (red). The old lines "an owner category opens Today" (`inbox.test.ts`, also `fix_requested`; `push-tap.test.ts`, `job_taken` and "Where it lands") and the `job.view_all`-only hear line (`notifications-screens.test.ts`) change on purpose. Lines marked "as before" may already hold: guards
- [ ] 3. `inbox.ts`: `openTarget` for owner kinds
- [ ] 4. `owner-job`: done, canceled, Assign
- [ ] 5. `orRefused` in `use-notifications.ts`, `use-notification-settings.ts` and `useReminderSettings`
- [ ] 6. `hear.ts`: rows by the API's permission
- [ ] 7. `apps/mobile/AGENTS.md`: a line on what a closed job does on Owner job; the lines on `openTarget` and `hear.ts` still hold
- [ ] 8. Bundle within +1 KB; `code-reviewer`, `security-reviewer`, `spec-verifier`; `pnpm verify` green, retro, PR ready
