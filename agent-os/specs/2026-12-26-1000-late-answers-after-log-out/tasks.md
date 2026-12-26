# Tasks: an answer that lands after log out is dropped (B697)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26. Sources: `product-spec.md` 8.6 and F15, and the rule
approved in `2026-12-22-1100-clear-reads-on-sign-out`

- [ ] 1. Red: `session-api.test.ts` on a real session store and API client; the list's lines in the close and photo tests
- [ ] 2. `session-api.ts`, used by `app-auth.ts`
- [ ] 3. The list of closes, moves and photos takes a dropped answer as a lost one
- [ ] 4. `apps/mobile/AGENTS.md` line, retro, bundle size, `pnpm verify`
