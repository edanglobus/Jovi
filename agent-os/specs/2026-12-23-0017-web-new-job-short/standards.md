# Standards that apply

- `web/app.md`: the app shows, the API decides; logic in plain `.ts`, DOM tests in `*.dom.test.tsx`
- `global/reuse.md`: one `Drawer`; keep `centsOfText`, `addressWithNote`, `useBusinessDay`, `priceRangeText`
- `global/encapsulation.md`: B469 opens New job through `features/ui`, never by importing new-job
- `security/permissions.md`: check actions, not roles, before a part shows or a read is sent
- `database/money-and-time.md`: cents, and times in the business's zone, sent as UTC
- `global/constants-and-text.md`: every word through `t()`; `@jovi/ui/web` gets its words as props
- `global/naming.md`, `global/coding-style.md`: small files, glossary words
- `testing/tdd.md`: old test lines change only where `tasks.md` names them

Drafts hold personal data: `sessionStorage` only, the user id in the key, never in a URL or a log.
