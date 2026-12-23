# Tasks: trade packs for six more trades (B471, B488)

Status: approved
Spec approved by: Edan on 2026-12-22, derived by autopilot from his approval of the parent spec
(`../2026-12-22-2340-setup-and-business-settings`)

- [x] 1. Save spec documentation, contract `confirmGetStartedSetup` (not in the routes list yet)
- [x] 2. Red: packs, icons (`names.test.ts` too), create a business, `get_started.sql`, the route,
      `job-types.dom.test.tsx`. Add the route to `analyticsRoutes`, run `pnpm contract`. Add the function to the list in
      `business_isolation.sql`
- [x] 3. Green: pack files, `icon` on a pack, `jobTypeIcons`, the empty pack; `pnpm contract` for the new enums
- [x] 4. Green: `JOB_TYPE_ICONS`, the phone `Icon.tsx` and the web `JobTypeIcon.tsx`
- [x] 5. Green: the migration (check its number against `pre-develop` and open PRs), repo, use case, route
- [x] 6. Green: Continue in `use-setup-job-types.ts` sends the confirm
- [x] 7. Docs: `apps/web/AGENTS.md` (setup), `packages/ui/AGENTS.md` if it lists icons, the "Ticking a step" line in
      `../2026-12-22-1329-get-started/acceptance.md`
- [ ] 8. `pnpm verify` green, reviews (security and db too), retro, PR ready
