# Standards for B210

- `api/http-contract.md`: additive field in the contract, `pnpm contract`, response checked
- `database/migrations.md` (and the `db-migration` skill): new migration, `create or replace`,
  never edit a merged one; definer function keeps its caller check, revoke and grant
- `database/money-and-time.md`: integer cents, half up, months in the business time zone
- `global/reuse.md`: average from `analytics.numbers_of` (B26), `showNumber`, `t("insights.avgTicket")`
- `web/app.md`: logic in `archive.ts`, page with `renderToString`, words in `src/i18n/en.ts`
- `security/permissions.md`: scope decided by the API (`analytics.view_all`), display only on web
- `testing/tdd.md`: Given/When/Then names, tests next to code, pgTAP for SQL
