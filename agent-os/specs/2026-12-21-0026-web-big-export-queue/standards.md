# Standards for B303

- `web/app.md` (features with one door, TanStack Query, `t()`, tokens, `useVisible`, page logic
  in plain `.ts`, `*.dom.test.tsx` for focus and keyboard, file downloads)
- `global/encapsulation.md` (shell imports `features/notifications` only through `index.ts`),
  `reuse.md` (`Banner`, `Button`, `Icon`, `useOnline`, `useVisible`, `useNow` from
  `features/ui`; `useExport` extended, not copied), `constants-and-text.md` (`EXPORT_*` from
  `@jovi/shared`, `EXPORT_POLL_MS` named), `naming.md` ("export", "notification"), `errors.md`
- `security/input-and-data.md` (a signed link is never logged, stored or put in the URL bar of
  the app; filters never in the URL), `security/permissions.md` (display only; the API checks)
- `testing/tdd.md`, `test-types.md`, `permission-matrix.md`
