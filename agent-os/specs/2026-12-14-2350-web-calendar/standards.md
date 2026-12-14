# Standards for B104

- `web/app.md`: thin route, feature behind `index.ts`, TanStack Query, `getApi()`, `t()`, token CSS variables, start/end, `renderToString` tests, page logic in plain `.ts`, `*.dom.test.tsx` only for real DOM needs
- `global/encapsulation.md`, `global/reuse.md`: calendar time code moves down to `@jovi/shared`; `useVisible`, `useNow`, business pick move down to `features/ui`; reuse `PageHeader`, `EmptyState`, `LoadingState`, `ErrorState`, `Banner`, `OfflineBanner`, `Button`, `Icon`, `pageState`
- `global/constants-and-text.md`: words in `src/i18n/en.ts`, `CALENDAR_REFRESH_MS` and hour range as named constants
- `global/naming.md`, glossary: job statuses, "tech", "Unassigned"
- `database/money-and-time.md`: UTC from the API, shown in the business time zone
- `security/permissions.md`: page shown by action (`job.view_all`), display only
- `testing/tdd.md`: Given/When/Then names, tests next to code
