# References for B147

- Design: `design/web/calendar-week-and-assign/` README, `calendar-assign-tech-drawer.png`,
  `calendar-assign-tech-tech-busy.png`, `calendar-move-to-another-tech-drawer.png`,
  `calendar-assign-tech-error.png`
- Calendar on web: `apps/web/src/features/calendar/`, specs `../2026-12-14-2350-web-calendar`,
  `../2026-12-15-0010-web-week-view`
- Free techs route (B145): `getFreeTechs` in `packages/shared/src/contract/jobs.ts`, spec `../2026-12-15-0107-free-techs`
- Assign (B13, B23): `assignJob` in `packages/shared/src/contract/dispatch.ts`, specs `../2026-12-14-0020-offer-accept`, `../2026-12-14-2030-calendar`
- Take back and reassign (B109): `takeBackJob`, spec `../2026-12-15-1947-take-back-job`; open
  question issue #333 (defaults: no take-back after Arrived, new tech not told)
- Web drawer pattern: `apps/web/src/features/jobs/components/JobDrawer.tsx`, `Drawer` in `apps/web/src/features/ui`
