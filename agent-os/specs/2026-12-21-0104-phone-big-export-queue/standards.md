# Standards for B302

- `mobile/features.md` (one door per feature, logic in plain `.ts`, hooks thin),
  `components.md`, `ui-and-design.md` (tokens, sheet from the design)
- `global/encapsulation.md` (history and notifications reach `shareDevice` only through
  `shell/index.ts`), `reuse.md` (`ShareDevice`, `totalJobs`, `exportRequest`, `inboxRows`,
  `randomUUID` from `expo-crypto` as `use-settle`), `constants-and-text.md` (`EXPORT_*` from
  `@jovi/shared`, words in `i18n/en.ts`), `naming.md` ("export", "notification"), `errors.md`
- `security/input-and-data.md` (a signed link is never logged, stored or put in a route),
  `security/permissions.md` (display only; the API checks)
- `testing/tdd.md`, `test-types.md`, `permission-matrix.md`
