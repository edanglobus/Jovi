# Standards for B241

- `web/app.md`: feature behind `index.ts`, TanStack Query, `getApi()`, `t()`, token CSS, page logic in plain `.ts`, `renderToString` tests
- `global/encapsulation.md`, `global/reuse.md`: money never imports jobs; shared correction pieces move down to `features/ui` (as B263); reuse `Drawer`, `Button`, `TextField`, `cardStyle`, `moneyKey`, `personName`, `useBusinesses`
- `global/constants-and-text.md`: words in `src/i18n/en.ts`; `MAX_CORRECTION_REASON` from `@jovi/shared`
- `database/money-and-time.md`: integer cents, the API splits (never the app); times in the business zone
- `api/http-contract.md`: `Idempotency-Key` per amount, reused on retry
- `security/permissions.md`, `security/input-and-data.md`: shown by action (`job.change_amount_after_close`); the note is user text, shown as text
- `testing/tdd.md`: Given/When/Then names, tests next to code
- ADR 0010, ADR 0016. Base specs: B196 `../2026-12-15-1445-fix-requests-web/`, B240 `../2026-12-18-2300-web-owner-correction/`, B259 `../2026-12-19-0026-correction-reason/`
