# References for B146

- Design: `design/web/calendar-week-and-assign/` README, `calendar-week-default.png`, `calendar-week-empty.png`, `calendar-day-error.png`
- Day view (B104): `apps/web/src/features/calendar/`, spec `agent-os/specs/2026-12-14-2350-web-calendar`
- Calendar route: `packages/shared/src/contract/jobs.ts` `getCalendar` (`days` up to `MAX_CALENDAR_DAYS` = 7), spec `agent-os/specs/2026-12-14-2030-calendar`
- Shared week helpers: `packages/shared/src/calendar/calendar.ts` (`weekStart`, `calendarRequest`, `weekDays`, `lanes`)
- Phone week view for the same helpers: `apps/mobile/src/features/calendar/`
