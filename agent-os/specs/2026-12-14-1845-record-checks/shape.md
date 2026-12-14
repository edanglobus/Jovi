# Shape: Record checks enforced (B40)

Source: backlog B40 (ADR 0010, 0014; follow-up of B34). Four parts.

- **Route check test**: a handler that touches a business must call `assertCan` or `assertMember`
  with the business of the record or body (ADR 0010). Two guards, no product choice:
  1. runtime: `assertCan`/`assertMember` mark the caller; `mountRoute` throws a 500
     `internal_error` ("did not check the business") when a signed-in route's handler ends without
     a mark, so the data never leaves. A route may opt out with `noBusinessCheck: "<reason>"` in
     its contract (the reason is read by people; today: create business, join invite, list
     notifications across all businesses, read my own notification)
  2. static: a test reads every `*.routes.ts`, finds each `mountRoute(app, route, ...)` and fails
     when its handler text has no `assertCan`/`assertMember` and the route has no
     `noBusinessCheck`; it also fails when a contract route is mounted nowhere
- **Per-key list helper**: `platform.my_business_ids_with(key) returns uuid[]`, same joins as
  `platform.can`, run once per query as `business_id = any ((select ...)::uuid[])` (an initplan,
  like `my_business_ids`). Policies on the big tables use it instead of `can()` per row:
  `jobs.jobs`, `jobs.job_events`, `jobs.job_parts`, `ledger.entries`, `ledger.settlements`,
  `customers.customers`, `dispatch.job_offers`. Same rows, so the old pgTAP suites prove nothing
  changed. Small identity tables keep `can()`
- **Two-business sweep**: pgTAP in `business_isolation.sql`: Dan owns business A and is a tech in
  business B. For every business table (from the catalog): in B he sees only what a tech sees
  with membership alone (never jobs, customers, ledger, settlements of B); in A he sees what the
  owner sees; with his B membership disabled he sees no B row and A is unchanged
- **Token size**: the access token hook puts at most 20 businesses in `businesses` (oldest
  membership first), a constant in the function. 20 x (id + up to 17 keys) is about 7 KB, well
  under header limits. **Decision (reversible)**: over the cap the newest memberships are left
  out of the token (the API then answers 404 for them, deny by default); not an error, so a
  person is never locked out. Open for Edan: whether a tech may be in more than 20 businesses at all
