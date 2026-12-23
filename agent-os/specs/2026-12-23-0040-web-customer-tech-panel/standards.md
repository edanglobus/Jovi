# Standards that apply

- `web/app.md`: the app shows, the API decides; logic in plain `.ts`, DOM tests in `*.dom.test.tsx`
- `global/reuse.md`: the job panel's hooks move once and three pages use them; no second copy
- `global/encapsulation.md`: jobs and money only through their `index.ts`; panel parts from `@jovi/ui/web`
- `security/permissions.md`: check actions in the shown business, not roles; the API checks every call
- `database/money-and-time.md`: whole cents as sent, no sums in the app; days in the business time zone
- `global/constants-and-text.md`: every word through `t()`; words fit any service business
- `testing/tdd.md`: only the old lines listed in `shape.md` change
