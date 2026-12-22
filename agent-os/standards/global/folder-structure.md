# Folder Structure

Checked by `scripts/check-structure.mjs` (pre-commit + CI) and `pnpm boundaries`.

```
apps/<app>/                 runnable apps only: api, mobile, web
packages/<pkg>/src/         shared code, index.ts is the door
supabase/                   migrations/, tests/, pgadmin/ (local viewer config)
infra/terraform/            bootstrap/, stack/, modules/<name>/, envs/<env>.*
design/                     Figma exports: mobile/<section>/, web/<section>/, components/, workflow/, brand/, v4/, INDEX.md, manifest.json
agent-os/                   product/, standards/, specs/, decisions/, learnings.md
scripts/                    repo tooling (CI and hook scripts), db/ for the DB test harness,
                            load/ for the k6 load test, restore/ for the monthly restore test,
                            perf/ for the web and phone performance baseline
.claude/  .github/          agent and CI config
```

- No new top-level folder without updating this standard and the script
- `apps/api/src/` holds only `platform/`, `modules/`, `integrations/` and entry files
  (`app.ts`, `server.ts`)
- Module: `apps/api/src/modules/<module>/` with `index.ts`, `domain/`, `application/`,
  `adapters/http|db/` (hexagonal, see `standards/api/modules.md`), tests next to each file
- Integration: `apps/api/src/integrations/<kind>/` with `index.ts`, `port.ts`, `fake.ts`,
  `<vendor>.ts`
- App: `apps/mobile/src/app/` routes only; `src/features/<feature>/` with `index.ts`,
  `screens/`, `components/`, `hooks/`, `api.ts`
- Web (ADR 0016): `apps/web/src/routes/` routes only; `src/features/<feature>/` with `index.ts`,
  `pages/`, `components/`, `hooks/`, `api.ts`; `src/i18n/` for its UI text. Shared web
  components live in `features/ui/`, the sidebar frame in `features/shell/`
- Shared homes (`constants-and-text.md`): `packages/shared/src/constants/` for constants,
  `apps/mobile/src/i18n/` and `apps/web/src/i18n/` for UI text (`en.ts`, later `he.ts`)
- Tests sit next to their code as `*.test.ts(x)`; `x.db.test.ts` and `x.dom.test.tsx` pair with `x.ts(x)` too. No `__tests__/` folders
- Every module, integration, feature and package has an `index.ts`. Missing door = CI fails
- Folder names: kebab-case, singular for a kind of thing (`integrations/sms`), plural for a
  list of them (`modules/`, `features/`)
