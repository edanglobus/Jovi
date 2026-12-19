# Tasks: Exit plan, migrations on plain Postgres (B181)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15
(Every line traces to `agent-os/product/scale-1000.md` B181, which Edan approved in PR 238, and
backlog row B181. No product decision is made here: choosing replacements is out of scope.)

- [x] 1. Save spec documentation
- [x] 2. Failing tests: `scripts/exit-plan.test.mjs` (scan, list, CI, checklist) (red)
- [x] 3. `scripts/db/supabase-only.json`, `scripts/exit-plan.mjs` (reuse helpers from
      `scripts/db-smoke.mjs` where they fit), `scripts/exit-plan.sh` (green), refactor
- [x] 4. CI job `exit-plan` in `.github/workflows/ci.yml` (`postgres:17` service, no secret)
- [x] 5. Docs: `infra/README.md` "Leaving Supabase (exit plan)" checklist, `supabase/AGENTS.md`
      one line (a new Supabase-only part needs a list entry, a stub line and a checklist line),
      `scale-1000.md` B181 how to run
- [x] 6. Run `scripts/exit-plan.sh` on a local stock Postgres; `pnpm verify` green, retro done,
      PR ready
