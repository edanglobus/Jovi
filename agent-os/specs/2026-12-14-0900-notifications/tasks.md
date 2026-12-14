# Tasks: Notifications API (B21)

Status: in progress
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Contract `listNotifications`, `readNotification`, `listNotificationSettings`,
      `setNotificationSetting` (messaging), categories in `@jovi/shared`, `pnpm contract`
- [x] 3. pgTAP from acceptance (red), then migration: `messaging.notifications`,
      `messaging.settings`, `messaging.record`, `notify_offers`, reads, mark read, settings (green)
- [x] 4. Push port + fake (`integrations/push`, `PUSH_PROVIDER`), event bus in the app,
      `OffersSent` from dispatch, messaging listener (tests first)
- [x] 5. Use cases, repo and routes (tests first)
- [x] 6. Docs, `pnpm verify`, reviewers, retro, PR ready
