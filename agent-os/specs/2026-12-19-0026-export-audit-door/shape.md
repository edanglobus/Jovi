# Shape: Settlement export audit row gets its own door (B265)

## Scope

The settlement export (`exportSettlement`, B71) keeps its audit row through `audit.record_export`
today. That door is the jobs export's (B27): it writes table `jobs.jobs` with a random row id and
checks only membership, and the API writes it after the file is built. The #388 review (B235) gave
tech pay its own door; learning 2026-12-18 (#388): "a new export kind gets its own audit door that
checks its right live with `platform.can` and names its own table; call it before building the
file". This item does the same for the settlement export. The file, its sheets and its numbers
do not change.

Sources: product spec 8.6 (audit log: "every sensitive action ... export ... with who, what,
when"; matrix "Export to Excel: owner yes, tech own only"; "checks actions, not roles", DB as the
last net), F12 (Excel export per settlement); the #388 review and learning above; the approved
B71 spec `2026-12-15-0800-monthly-archive` (a tech exports their own settlement).

## Database (new migration, no table change)

`audit.record_settlement_export(business uuid, settlement uuid, jobs integer) returns uuid`,
security definer, `search_path = ''`, granted to `jovi_api` only, listed in
`supabase/tests/business_isolation.sql`. Like `audit.record_tech_pay_export`:

- No caller, not a member of `business` (live), or the settlement is not in `business`: 42501
- The export right, checked live with `platform.can`: `export.run`; or, for the caller's own
  settlement (`tech_id = auth.uid()`), `balance.view_own` (8.6 "tech: own only"; the tech role
  holds no `export.run`, and B71 lets a tech export their own). Neither: 42501
- `jobs` null or below 0: 22023
- Writes one `audit.record(business, auth.uid(), 'export.run', 'ledger.settlements', settlement,
null, {"jobs": n}, null)`: the table it exports and the settlement's id as the row id. Only the
  count, no personal value (ADR 0011)

`audit.record_export` stays as it is, for the jobs export only.

## API (`apps/api/src/modules/analytics`)

- `SettlementExportRepo` gets `recordExport(userId, businessId, settlementId, jobs)`, the Postgres
  side calling `audit.record_settlement_export($1, $2, $3)` as the caller (like `TechPayRepo`)
- `exportSettlement` reads, then records through the new door, **then** builds the file. It no
  longer takes `AuditLog`; `platform/audit.ts` stays the jobs export's door only
- The route keeps `assertCan(..., "balance.view_own")` and 404 for "not a member" (removed since
  the token: the read already answers not found). A 42501 from the audit door after a good read
  means the export right was removed live: 403 `permission_denied`, no file

## Contract

`exportSettlement` route, method and path unchanged. Only its 403 `when` text grows: "or lacks
`export.run` for a settlement not their own, checked live". `pnpm contract` refreshes
`apps/api/openapi.yaml`.

## Out of scope

See `acceptance.md`.
