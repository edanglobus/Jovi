# Acceptance: DB connection pool limits and the transaction pooler (B175)

Sources: backlog row B175, `product/scale-1000.md`, product spec 8 (transaction pooler, Cloud Run
max instance cap), ADR 0014, env-config spec (B53). Config lines become vitest in
`apps/api/src/platform/config.test.ts`; db lines in `apps/api/src/platform/db.test.ts`; guard
lines in `apps/api/src/platform/outside-transaction.test.ts` and `apps/api/src/app.test.ts`.

## Pool size in config

- [ ] Given no DB_MAX_CONNECTIONS, when the API config loads, then the pool size is 5
- [ ] Given DB_MAX_CONNECTIONS=8, when the API config loads, then the pool size is 8
- [ ] Given DB_MAX_CONNECTIONS of 0, 51, 2.5 or "many", when the API config loads, then it fails and the message names DB_MAX_CONNECTIONS
- [ ] Given a pool size of 8, when the database options are built, then max is 8 and prepared statements are off
- [ ] Given .env.example, when its names are compared with the API schema, then DB_MAX_CONNECTIONS is in both (existing drift test)
- [ ] Given the Terraform stack, when its API env names are read, then DB_MAX_CONNECTIONS is one of them and the schema knows it

## Pooler mode

- [ ] Given a DATABASE_URL on port 6543, when the config summary is made, then the pooler is "transaction"
- [ ] Given a DATABASE_URL on a pooler.supabase.com host and port 5432, when the config summary is made, then the pooler is "session"
- [ ] Given a DATABASE_URL on another host with no port, when the config summary is made, then the pooler is "direct"
- [ ] Given no DATABASE_URL, when the config summary is made, then the pooler is "none"
- [ ] Given any DATABASE_URL, when the config summary is made, then it has the pooler mode and pool size and never the url, user, password or host
- [ ] Given APP_ENV dev, staging or prod and a pooler other than "transaction", when the API starts, then it logs a warning that names DATABASE_URL and the transaction pooler, and still starts
- [ ] Given APP_ENV local and a "direct" url, when the API starts, then no pooler warning is logged

## Instances x pool under the pooler limit

- [ ] Given each Terraform environment file, when its max_instances, db_max_connections and supabase_instance_size are read (stack defaults when unset), then 2 x max_instances x db_max_connections is at most the pooler client limit of that size
- [ ] Given a Terraform environment file with a supabase_instance_size the test has no limit for, when the test runs, then it fails and names the size

## No vendor call inside a transaction

- [ ] Given work running inside db.asCaller, when it asks insideTransaction(), then the answer is true; outside, false (real db, `*.db.test.ts`, and fake db)
- [ ] Given work running inside db.asSystem, when it asks insideTransaction(), then the answer is true
- [ ] Given a port wrapped with outsideTransaction, when a method is called inside a transaction, then it throws VendorCallInTransaction naming the port and method and the vendor is not called
- [ ] Given a port wrapped with outsideTransaction, when a method is called outside a transaction, then the vendor gets the same arguments and its answer comes back unchanged
- [ ] Given a wrapped call that throws VendorCallInTransaction, when the error message is read, then it has no argument value (no phone, token or address)
- [ ] Given createApp, when it is built with fakes or real ports, then push, SMS, maps, storage and the session minter it uses are all wrapped
- [ ] Given the whole API test suite, when it runs with the wrapped fakes, then no test hits VendorCallInTransaction (any found is fixed by moving the call after the transaction)

## Permissions

- No route, data access or permission changes; nothing to check by role or business

## Out of scope

- Changing the GitHub environment `dev` `DATABASE_URL` (owner url for migrations, stays on the session pooler)
- Setting the Secret Manager `database-url` value (Edan, with the cloud setup)
- Supabase compute size or Supavisor pool size changes (B180, Edan)
