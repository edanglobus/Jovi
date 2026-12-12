# Supabase (database)

- `migrations/`: SQL, one Postgres schema per API module. Create with
  `supabase migration new <name>`. Never edit a migration that is on main
- `tests/`: pgTAP tests for RLS and triggers (`supabase test db`)
- Local DB: `supabase start` (Docker), then `supabase db reset` to apply migrations
- Real databases get migrations only through CI
- Use the `db-migration` skill. Standards: `@agent-os/standards/database/`
- The Supabase MCP in `.mcp.json` is read-only. Once the dev project exists, add
  `&project_ref=<dev ref>` to its URL so agents can never reach staging or prod
