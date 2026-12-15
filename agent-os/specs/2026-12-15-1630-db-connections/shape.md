# Shape: DB connection pool limits and the transaction pooler (B175)

Sources: backlog row B175; `product/scale-1000.md` (B175: many Cloud Run instances can't run out
of DB connections; Supabase Micro); product spec 8 (API connects through the Supabase transaction
pooler with a Cloud Run max instance cap); ADR 0014 (`jovi_api`, `prepare: false`); env-config
spec `2026-12-13-2330-env-config` (typed schema, `.env.example` is the list, same names, Terraform
names checked).

## Scope

1. **`DB_MAX_CONNECTIONS`** in the API config: whole number 1 to 50, default 5 (today's hard-coded
   value), so the CI and deploy docker smoke runs keep starting with no new variable. In
   `.env.example`, and Terraform passes it from `api.db_max_connections` (default 5, validated
   1 to 50). `server.ts` builds the pool with it
2. **Both pooler modes work.** The driver keeps `prepare: false` (Supavisor transaction mode,
   port 6543, can't keep prepared statements), which also works on the session pooler (5432)
   and a direct url. The pool options come from one pure function (`postgresOptions`) so a unit
   test can pin them
3. **Pooler mode in the startup log**: the summary says `transaction` (port 6543), `session`
   (`*.pooler.supabase.com` on 5432), `direct` (any other url) or `none`, and the pool size; never
   the url. In dev, staging and prod a mode other than `transaction` logs a warning (not a
   failure: the API still starts, so a not-yet-switched secret breaks nothing)
4. **Instances x pool under the pooler limit**: a vitest reads each `envs/*.tfvars`
   (`max_instances`, `db_max_connections`, `supabase_instance_size`, defaults from
   `stack/variables.tf`) and checks `2 x max_instances x db_max_connections` is at most the
   Supavisor client limit of that compute size (Micro 200; table in the test, from Supabase's
   compute docs, link in a comment). The 2x is the deploy overlap: during a rollout the old and
   new revision both run at full size
5. **No vendor call inside a transaction** (a test, enforced at runtime): `platform/db.ts` marks
   the work of `asCaller` and `asSystem` with `AsyncLocalStorage` (the fake db too);
   `insideTransaction()` reads it. `createApp` wraps every vendor port it gets or makes (push,
   SMS, maps, storage, session minter; email where wired) with `outsideTransaction(name, port)`:
   a call inside a transaction throws `VendorCallInTransaction` naming the port and method,
   never the arguments. So every existing route test with the fake db checks the rule. Spreadsheet
   writing is local (no network) and is not wrapped

No API route, contract or migration changes. No table changes.

## Why a runtime guard, not lint

Biome has no rule for "call X inside callback Y", and a regex scan misses calls made through a
helper. The guard sees every real call path the tests run, in fakes and real adapters alike.

## Out of scope

- Changing the GitHub environment `dev` `DATABASE_URL`: it is the owner url for migrations,
  restore dump and smoke checks; `supabase db push` and `pg_dump` need session mode or direct,
  so it stays on 5432. The API's own url is the Secret Manager secret `database-url` (Terraform
  comment already says transaction mode)
- Putting a value in Secret Manager `database-url` (Edan, when the cloud is set up; note in the PR)
- Raising Supabase compute or the Supavisor pool size (B180 decides, Edan pays)
- A per-statement prepared-statement switch (not needed: always off)
