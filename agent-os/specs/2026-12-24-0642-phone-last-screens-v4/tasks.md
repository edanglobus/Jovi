# Tasks: Me, Account, Notifications and My schedule in v4 (B354)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-24

- [x] 1. Spec, with the list of screens left and the base size
- [x] 2. Red: tests for every acceptance line; change only the tests listed in `shape.md`
- [x] 3. `PageSection` and `CardPart` in `@jovi/ui` (stories, `packages/ui/AGENTS.md`), `EditPage` and `ReadNote` in `features/shell`; Business settings and Customers use them
- [x] 4. Me and Sign out, then measure the bundle
- [x] 5. Account, its edit pages, the shared code step, Delete account's tokens
- [x] 6. Notifications: list, empty, settings, off row, "Don't miss a job"
- [x] 7. My schedule
- [x] 8. Offline bar, left out notice, "Coming soon"
- [x] 9. Delete the old parts and unused words (`typography` waits for B355); run the import check of the last section
- [x] 10. Look at each page beside its picture and at 320 wide (large text needs a phone: Storybook has none)
- [ ] 11. Measure against the base (merge `pre-develop` first); `apps/mobile/AGENTS.md`; `pnpm verify` green; reviews; PR ready
