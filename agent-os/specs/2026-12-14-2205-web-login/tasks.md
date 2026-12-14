# Tasks: Web log in (B97)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [ ] 2. Write failing tests: shared auth logic and `canUseOwnerWeb`, web tab storage and adapter options, log in steps, session guard, `getApi()` token and 401, pages with `renderToString` (red)
- [ ] 3. Move `auth-client.ts`, `login.ts`, `session.ts`, `claims.ts` (and tests) from `apps/mobile/src/features/auth` to `packages/shared/src/auth/`; export them; mobile imports from `@jovi/shared`
- [ ] 4. Add `canUseOwnerWeb` to `packages/shared/src/auth/`
- [ ] 5. `apps/web`: add `@supabase/supabase-js` (`pnpm add`, lockfile by pnpm only); `features/auth/` with `tab-storage.ts`, `supabase-auth-client.ts`, `web-auth.ts`, `log-in-steps.ts`, hooks, `pages/LogInPage.tsx`, `pages/UsePhoneAppPage.tsx`, `index.ts`
- [ ] 6. `src/api.ts`: `getApi()` with the session's `getAccessToken` and `onUnauthorized`
- [ ] 7. Routes: `/log-in`, guard on the root; i18n keys in `src/i18n/en.ts`
- [ ] 8. Docs: `apps/web/AGENTS.md`, `standards/web/app.md` (session in tab storage, owners by `job.view_all`), `packages/shared/AGENTS.md`, `architecture.md` if it lists auth
- [ ] 9. `pnpm verify` green, reviewers (security-reviewer: auth), retro done, PR ready
