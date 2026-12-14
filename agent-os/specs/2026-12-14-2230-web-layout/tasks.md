# Tasks: Owner web layout (B99)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Write failing tests (red): `nav.ts` (`activeSection`, `visibleSections`, order and groups), `toggleCollapsed`, `pageState`, `online.ts`, drawer key handling, table row select; pages and components with `renderToString`; no raw hex, `t()` only
- [x] 3. `features/ui/`: `layout.ts`, `Icon`, `Button`, `PageHeader`, `Table`/`TableRow`, `Drawer`, `EmptyState`, `LoadingState`, `ErrorState`, `Banner`/`OfflineBanner`, `page-state.ts`, `online.ts` + `useOnline`, `index.ts`
- [x] 4. `features/shell/`: `nav.ts` (with `toggleCollapsed`), `WebSidebar`, `AppShell`, `ComingSoonPage`, `NotFoundPage`, `index.ts`
- [x] 5. Routes: pathless shell layout route under root, eight section routes, router `notFoundComponent`; drop `HomePage` from `features/start`; i18n keys in `src/i18n/en.ts`
- [x] 6. Docs: `apps/web/AGENTS.md` and `standards/web/app.md` (shell, `features/ui`, page states, nav list), `standards/global/folder-structure.md` (web `features/ui` and `features/shell`)
- [ ] 7. `pnpm verify` green, reviewers, retro done, PR ready
