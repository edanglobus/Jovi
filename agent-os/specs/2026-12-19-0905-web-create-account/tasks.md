# Tasks: Web Create account, email code, then business setup step 1 (B275)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation
- [ ] 2. Write failing tests: sign up steps (form, code, each API answer), gate `set_up` page, setup steps (checks, call order, retry with the same id, time zone), web `refreshSession`, pages with `renderToString` and a DOM test, i18n keys (red)
- [ ] 3. `supabase-auth-client.ts`: `refreshSession()`; unconfigured side fails closed
- [ ] 4. `auth`: sign up steps on the shared `askSignUpCode` and `finishSignUp`, `use-create-account` hook, create account and code page, `/create-account` route, log in link; `web-auth.ts` `pageFor` gains `set_up`, `auth-gate.ts` lets `/create-account` through when signed out
- [ ] 5. `features/setup`: `setup-steps.ts`, `use-set-up` hook, `SetUpBusinessPage`, `index.ts`; `AuthGate` shows it for `set_up`
- [ ] 6. i18n keys in `src/i18n/en.ts`
- [ ] 7. Docs: `apps/web/AGENTS.md` (sign up and setup), file headers
- [ ] 8. `pnpm verify` green, reviewers (security-reviewer: auth), retro done, PR ready
