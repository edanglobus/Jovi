# Standards for B146

- `web/app.md`: thin route, feature behind `index.ts`, TanStack Query, `getApi()`, `t()`, token CSS variables, start/end, `renderToString` tests, page logic in plain `.ts`, `*.dom.test.tsx` only for real DOM needs
- `global/encapsulation.md`, `global/reuse.md`: reuse `@jovi/shared` calendar time (`weekStart`, `calendarRequest`, `weekDays`, `lanes`, `placeBlock`, `nowLine`, `shiftDay`), B104's `looks.ts`, `Legend`, `Toolbar`, and `features/ui` (`EmptyState`, `ErrorState`, `LoadingState`, `Banner`, `OfflineBanner`, `Button`, `Icon`, `useNow`, `useVisible`)
- `global/constants-and-text.md`: words in `src/i18n/en.ts`; hours and refresh as named constants (B104's)
- `global/naming.md`, glossary: job statuses, "tech", "Unassigned"
- `database/money-and-time.md`: UTC from the API, shown in the business time zone
- `security/permissions.md`: page shown by action (`job.view_all`), display only
- `testing/tdd.md`: Given/When/Then names, tests next to code
