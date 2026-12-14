# Tasks: Shared tokens and web API client (B96)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [ ] 2. Write failing tests: shared tokens, CSS variables and drift, no raw hex, web client, RTL lint on `apps/web` (red)
- [ ] 3. Move tokens to `packages/shared/src/tokens.ts`, export them; `@jovi/ui` re-exports and depends on `@jovi/shared`
- [ ] 4. `apps/web/src/styles/`: `toCssVariables`, `tokens` script, committed `tokens.css`, imported in `main.tsx`
- [ ] 5. `apps/web/src/api.ts`: `createWebApi` and `getApi()` from config
- [ ] 6. `biome.json`: RTL plugin on `apps/web/**`
- [ ] 7. Docs: `constants-and-text.md`, `reuse.md`, `web/app.md`, `packages/ui/AGENTS.md`, `packages/shared/AGENTS.md`, `apps/web/AGENTS.md`, `architecture.md`, `tech-stack.md`
- [ ] 8. `pnpm verify` green, reviewers, retro done, PR ready
