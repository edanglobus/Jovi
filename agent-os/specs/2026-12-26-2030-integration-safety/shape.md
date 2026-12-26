# Safety fixes before integrations

From the structure review (Edan chose "Safety fixes now, then the base", 2026-12-26). No screen and no
API contract changes.

- **Each Supabase Auth call and file link stops after 10 seconds**, like the email, push and maps adapters. Today a hanging
  answer holds the log in open. The person gets the 503 they already get when Auth is down
- **Real file storage on dev** (B203). The pilot runs on dev, and dev signed links to a host that does not
  exist, so no photo, logo or invoice PDF could be saved. `storage_provider` is a new Terraform value
- **Staging and prod refuse a fake email, push or leaked-password check at startup.** A fake keeps the
  message in memory and answers "sent". SMS may stay fake: it is V1 (ADR 0020). Storage already answers
  503 there with no provider
- **Boundary rules for four holes** found by planting wrong imports: app routes and root files reaching
  inside a feature, an integration importing a module or another integration's inside file, and
  `platform/` importing an integration. The code breaks none of them today
- **Database test for modules that read each other's tables.** `pnpm boundaries` can't see SQL. The
  functions that do it today are a list in the test; a new one fails, and so does a line that is no longer true
