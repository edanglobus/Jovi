# Tasks: Web log in by email or username and password (B134)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation
- [ ] 2. Write failing tests: `password-steps` (fields, each API answer), web `adoptSession` (tab, remembered, start fails, unconfigured), reset steps, pages with `renderToString` and the DOM test, i18n keys (red)
- [ ] 3. `supabase-auth-client.ts`: `adoptSession(tokens, { remember })` from the tail of `verifyCode`; `unconfiguredAuthClient` side fails closed
- [ ] 4. `password-steps.ts`: log in step and the forgot password steps on the shared `askPasswordReset` and `finishPasswordReset`
- [ ] 5. `hooks/use-log-in.ts` and `pages/auth-pages.tsx`: password form, reset step, code step; remove the phone code step, its texts and tests
- [ ] 6. i18n keys in `src/i18n/en.ts`
- [ ] 7. Docs: `apps/web/AGENTS.md`, `standards/web/app.md` if they say the web logs in by phone code; file headers in `features/auth`
- [ ] 8. `pnpm verify` green, reviewers (security-reviewer: auth), retro done, PR ready
