# Tasks: In-app calendar (B23)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [ ] 2. Contract: `getCalendar`, `assignJob` `allowOverlap` + 409 `tech_busy`, `JOB_REMINDER_MINUTES`, `MAX_CALENDAR_DAYS` (shape.md); `pnpm contract`. Lands with the red tests: the pre-push drift test refuses a contract route the app does not serve yet
- [ ] 3. Tests (red): pgTAP for `jobs.calendar`, `jobs.tech_busy_job_ids`, `dispatch.assign_job`, `messaging.remind_scheduled_jobs`; repo and route; sweep; app calendar logic
- [ ] 4. Migration (job_start, calendar, busy check, assign_job with allow_overlap, reminder sweep, unique index); repos, use cases, routes (green)
- [ ] 5. Messaging timer runs the reminder sweep too (green)
- [ ] 6. App: `features/calendar` logic (columns, placement, colors, week days, now line), hook with 15 s refresh, Day and Week views, states, List / Calendar switch on Today, i18n (green)
- [ ] 7. Docs, `pnpm verify`, reviewers, retro, PR ready
