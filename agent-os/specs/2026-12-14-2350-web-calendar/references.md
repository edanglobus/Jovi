# References for B104

- Design (page): `design/web/dispatch-board/dispatch-board-day-by-technician.png` (Figma `70:2508`)
- Design (states only): `design/web/02-dispatch-board-owner-and-dispatcher/` Loading, Error, Empty, Offline, Long content
- Phone overlap dialog (not used here, see Out of scope): `design/mobile/owner-companion-calendar/calendar-new-calendar-slot-overlap-warning.png`
- Calendar route: `packages/shared/src/contract/jobs.ts` `getCalendar`, spec `agent-os/specs/2026-12-14-2030-calendar`
- Phone calendar logic (moves to `@jovi/shared`): `apps/mobile/src/features/calendar/calendar.ts`, looks in `components/looks.ts`
- Web page model: `apps/web/src/features/dashboard/` (spec `agent-os/specs/2026-12-14-2300-web-dashboard`), shell `agent-os/specs/2026-12-14-2230-web-layout`
