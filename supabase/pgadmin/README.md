# pgAdmin (local database viewer)

pgAdmin is a web app for looking at a Postgres database: tables, rows, and a SQL editor.
Here it runs in Docker on your computer and is already connected to the local database.

## Run it

```bash
supabase start        # the local database, on port 54322 (Docker must be running)
supabase db reset     # optional: apply every migration from scratch
pnpm db:admin         # start pgAdmin
```

Open <http://localhost:5050>. No pgAdmin login, no database password: the server
**Jovi > Jovi local (supabase start)** is ready. Open it, then
`Databases > postgres > Schemas > <module> > Tables`. Right click a table,
**View/Edit Data > All Rows**. **Tools > Query Tool** opens the SQL editor.

Stop it with `pnpm db:admin:stop` when you are done: it has no login, so any program or web page
on this computer can reach it while it runs. Your pgAdmin settings stay in a Docker volume.

`servers.json` is read only the first time pgAdmin starts. After you change it, run
`docker compose down -v` (this also clears your pgAdmin settings) and `pnpm db:admin` again.

`supabase start` also gives you Supabase Studio at <http://localhost:54323>, the same table
editor the hosted projects have. Use whichever you like.

## See the data as one app user

pgAdmin logs in as `postgres`, a superuser, so it skips RLS and sees every business. To see
only what one user can see, run this in the Query Tool:

```sql
begin;
set local role authenticated;
-- RLS reads the user's active memberships live, so only the user id matters (ADR 0010)
select set_config('request.jwt.claims', '{"sub":"<auth user id>","role":"authenticated"}', true);
select * from identity.businesses;   -- now only that user's businesses
rollback;
```

## Deployed databases (dev, staging, prod)

We do **not** run pgAdmin in the cloud. A pgAdmin on Cloud Run would be a public login page in
front of every business's data, with a superuser that skips RLS.

- **Use Supabase Studio** (supabase.com/dashboard, Table Editor and SQL Editor). It is already
  there, costs nothing, and sits behind the Supabase login. Turn on MFA for that account
- **Want pgAdmin anyway?** Use this same local pgAdmin and add a server for **dev**: Supabase
  dashboard > Connect > Session pooler (host `aws-0-<region>.pooler.supabase.com`, port 5432,
  user `postgres.<project ref>`, SSL mode `verify-full` with the Supabase CA from the dashboard).
  The pooler works on IPv4; the direct host needs IPv6. Don't let pgAdmin save the password:
  this local pgAdmin has no login, so type it at the prompt
- **Staging and prod**: look, don't change. Studio's SQL Editor runs as `postgres` and can
  write, so only read there. For pgAdmin, use a read-only database role (to be added by a
  migration when we need it). Never save prod passwords in pgAdmin
