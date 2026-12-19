# Standards for B266

- `api/http-contract.md`: contract first, `pnpm contract`, errors listed on the route
- `db/*` and `supabase/AGENTS.md`: new migration only (never edit a merged one), same grants, read only, pgTAP test
- `web/app.md`: logic in plain `.ts` tested in node, words through `t()`, routes thin (`validateSearch`), `AppLink`
- `global/encapsulation.md`, `global/reuse.md`: the URL shape in `features/ui`, no insights to jobs import; reuse `monthBounds`, `monthName`, `jobs.payment.*`, `jobs.detail.source.*`, hour words from `breakdowns.ts` moved down if shared
- `global/naming.md`, glossary: lead source, weekday, done
- `testing/tdd.md`: Given/When/Then names, tests next to code
