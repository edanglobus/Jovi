# Standards that apply

- `web/app.md`: the app shows, the API decides; logic in plain `.ts`, DOM tests in `*.dom.test.tsx`
- `global/reuse.md`: one `Drawer`; keep `Menu`, `ButtonLink`, `techRows`, `resendTo` and `callUrl`
- `global/encapsulation.md`: the panel comes from `@jovi/ui/web`; Base UI stays inside `packages/ui`
- `security/permissions.md`: check actions, not roles
- `database/money-and-time.md`: cents as sent, times in the business time zone
- `global/constants-and-text.md`: every word through `t()`; `Drawer` gets its words as props
- `global/coding-style.md`, `global/naming.md`: small files, glossary words
- `testing/tdd.md`: old test lines change only where `tasks.md` names them
