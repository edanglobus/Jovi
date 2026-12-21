# Tasks: host the owner web on dev (B107)

Status: done
Spec approved by: Edan (blanket OK for pre-develop work; ADR 0016 left hosting to this item,
coordinator asked to build B107 on 2026-12-21) on 2026-12-21
(Hosting choice is small and reversible, recorded in ADR 0021.)

- [x] 1. Save spec documentation, ADR 0021
- [x] 2. Red: `platform/http/web-host.test.ts` (HW1 to HW13, HW15, HW18), config tests (HW14,
      HW17), Dockerfile test (HW16)
- [x] 3. Green: `createWebHost` in `platform/http`, `WEB_DIR` config, wiring in `app.ts` and
      `server.ts`
- [x] 4. Infra: Dockerfile, deploy smoke test, Terraform env + dev.tfvars, `.env.example`
- [x] 5. Docs: infra/README (web, app builds), apps/web/AGENTS.md, backlog B107 done, B57/B203
      notes
- [x] 6. `pnpm verify` green, retro, PR
