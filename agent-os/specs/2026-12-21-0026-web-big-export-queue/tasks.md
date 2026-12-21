# Tasks: web Export to Excel for big exports (B303)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-21
(Every line traces to product spec F12 (background export, short-lived signed link) and F17 /
in-app notification center, v0-acceptance F12 and F17, the B173 spec (routes, constants, states,
Out of scope row 2) and the approved designs 253:13033, 254:12789 and 161:8593. Panel "Try
again" / "Export again" and the period label need an API change and are Out of scope.)

- [x] 1. Save spec documentation
- [x] 2. Red (`test-writer`): `insights.test.ts` / `archive` banners, `use-export` choice and
      polling, `insights-page` and `archive-page` dom tests (WQ1 to WQ15, WQ24, WQ25);
      `features/notifications` logic and panel dom tests, shell bell (WQ16 to WQ23, WQ26)
- [x] 3. Green: insights `api.ts`, `use-export.ts`, banners, `ExportButton`
- [x] 4. Green: `features/notifications` (api, hook, panel), shell toolbar and bell, i18n
- [x] 5. Refactor; docs: `apps/web/AGENTS.md` (insights export line, notifications feature,
      shell toolbar), `standards/web/app.md` file downloads (signed link)
- [ ] 6. `pnpm verify` green, reviewers, retro, PR ready
