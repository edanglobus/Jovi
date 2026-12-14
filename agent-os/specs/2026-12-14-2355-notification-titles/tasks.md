# Tasks: Notification rows show the job title and business name (B141)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

Product question 1 in `shape.md` goes to a `needs-edan` issue; the build hides the title until
he answers.

- [x] 1. Save spec documentation
- [x] 2. Tests (red): pgTAP lines in `supabase/tests/notifications.sql`; API lines in `messaging.routes.test.ts`; app lines in `features/notifications/inbox.test.ts`
- [x] 3. Contract (first build commit, with the handler): `listedNotificationSchema` in `contract/messaging.ts`, export in `packages/shared/src/index.ts`, `pnpm contract`, commit `apps/api/openapi.yaml`
- [x] 4. Migration: `identity.business_name`, `jobs.title_seen_by_caller`, `messaging.notifications_page` with `business_name` and `job_title`
- [x] 5. API: repo `page` parses the fields; `listNotifications` answers `ListedNotification`
- [x] 6. App: `inbox.ts` title and subtitle; `NotificationRow` second line; fixtures with the new fields
- [ ] 7. `pnpm verify`, reviewers (with `security-reviewer` and `db-reviewer`), retro, PR ready
